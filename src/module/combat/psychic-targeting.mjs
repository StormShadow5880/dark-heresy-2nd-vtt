/**
 * Foundry side of the targets of a psychic power (rules/psychic-targeting.mjs): measures the distance and the line of sight, lets the
 * psyker pick the centre of an area on the map, and asks the GM before an unverified (manual) resolution. Runs BEFORE the Focus Power Test.
 */
import { autoCombatEnabled } from '../actions/combat-resolution-manager.mjs';
import { planTargets, radiusChoice, targetingOf, withExitPoint } from '../rules/psychic-targeting.mjs';

const tokenOf = (actor) => actor?.token?.object ?? actor?.getActiveTokens?.()[0] ?? null;

/** 'clear' | 'blocked' | 'unknown' (only what the canvas can tell reliably) */
export function lineOfSight(from, to) {
    try {
        const backend = CONFIG.Canvas?.polygonBackends?.sight;
        if (!from || !to || !backend?.testCollision) return 'unknown';
        return backend.testCollision(from, to, { type: 'sight', mode: 'any' }) ? 'blocked' : 'clear';
    } catch {
        return 'unknown';
    }
}

const metres = (from, to) => {
    try {
        const d = canvas.grid.measurePath([from, to]).distance;
        return Number.isFinite(d) ? Math.floor(d) : null;
    } catch {
        return null;
    }
};

/** Radius for the preview before the roll: only when the formula is fixed (no dice), otherwise null */
function previewRadius(targeting, pr, formula = targeting.radius) {
    if (formula === null || formula === undefined || formula === '') return null;
    try {
        const roll = new Roll(String(formula).replace(/@pr/g, String(pr ?? 0)));
        if (roll.dice?.length) return null;
        const value = roll.evaluateSync({ strict: false }).total;
        return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
        return null;
    }
}

/**
 * The psyker clicks the centre of the area on the map (Escape cancels); a circle shows the area when its radius is known. A targeted token
 * can be the preset (the circle starts there, Enter takes it) - it is never used without this explicit choice.
 */
export function pickPoint({ radius = null, preset = null } = {}) {
    return new Promise((resolve) => {
        const px = radius ? (radius * canvas.dimensions.size) / canvas.dimensions.distance : 0;
        const preview = new PIXI.Graphics();
        canvas.interface.addChild(preview);
        const snap = (p) => {
            const s = canvas.grid.getSnappedPoint ? canvas.grid.getSnappedPoint(p, { mode: CONST.GRID_SNAPPING_MODES?.CENTER ?? 1 }) : p;
            return { x: Math.round(s.x), y: Math.round(s.y) };
        };
        const at = (ev) => snap(ev.getLocalPosition?.(canvas.stage) ?? ev.data.getLocalPosition(canvas.stage));
        const draw = (p) => {
            preview.clear().lineStyle(2, 0xd8b66a, 0.9).beginFill(0xa02020, 0.25);
            preview.drawCircle(p.x, p.y, px || canvas.dimensions.size / 2);
            preview.endFill();
        };
        const move = (ev) => draw(at(ev));
        const done = (value) => {
            canvas.stage.off('pointermove', move);
            canvas.stage.off('pointerdown', click);
            window.removeEventListener('keydown', key, true);
            preview.destroy();
            resolve(value);
        };
        const click = (ev) => done(at(ev));
        const key = (ev) => {
            if (ev.key === 'Escape') done(null);
            else if (ev.key === 'Enter' && preset) done(snap(preset));
        };
        if (preset) draw(preset);
        canvas.stage.on('pointermove', move);
        canvas.stage.on('pointerdown', click);
        window.addEventListener('keydown', key, true);
        ui.notifications.info(`Click the centre of the area on the map${preset ? ' (Enter takes the targeted token as the centre)' : ''}, Escape cancels.`);
    });
}

/** the range that applies to the first point of a blast: `entryRange` of the data, else the range of the power */
function firstRangeOf(targeting, rd) {
    return previewRadius(targeting, rd.pr, targeting.entryRange) ?? (Number(rd.maxRange) || 0);
}

/**
 * Minimizes every open window while the psyker picks points on the map (so the map is free); the returned function restores
 * exactly the windows that were minimized here. Windows that are minimized already stay as they are.
 */
export function minimizeWindows() {
    const done = [];
    try {
        const apps = [...(foundry.applications?.instances?.values?.() ?? []), ...Object.values(ui.windows ?? {})];
        for (const app of new Set(apps)) {
            if (!app?.rendered || app.minimized || app.hasFrame === false || app.options?.window?.minimizable === false) continue;
            if (typeof app.minimize !== 'function') continue;
            try {
                app.minimize();
                done.push(app);
            } catch {
                /* one window that does not minimize must not stop the others */
            }
        }
    } catch {
        /* never block the targeting */
    }
    return () => {
        for (const app of done) {
            try {
                if (app.rendered && app.minimized) app.maximize();
            } catch {
                /* closed meanwhile */
            }
        }
    };
}

const esc = (t) => foundry.utils.escapeHTML(String(t));
const statusIcon = { ok: '✔', fail: '✘', unknown: '?', manual: '!' };

/** The psyker confirms the point with the checks shown: 'ok' | 'again' | 'manual' (GM) | null */
async function confirmPoint(plan) {
    const rows = plan.checks.map((c) => `<li>${statusIcon[c.status]} ${esc(c.text)}</li>`).join('');
    const buttons = [{ action: 'again', label: 'Choose again', icon: 'fa-solid fa-rotate-left' }, { action: 'cancel', label: 'Cancel', icon: 'fa-solid fa-xmark' }];
    if (!plan.blocking) buttons.unshift({ action: 'ok', label: 'Confirm centre', icon: 'fa-solid fa-check', default: true });
    else if (game.user.isGM) buttons.unshift({ action: 'manual', label: 'Resolve manually (not verified)', icon: 'fa-solid fa-hand' });
    const result = await foundry.applications.api.DialogV2.wait({ window: { title: 'Centre of the area' }, content: `<ul class="dh-targets-check">${rows}</ul>`, buttons, rejectClose: false, modal: false });
    return result === 'cancel' ? null : result;
}

/**
 * Fixes and validates the starting target or point of the power. Stores the plan on the roll data (`targetingPlan`, `targetPoint`) and
 * returns false when the roll must not be made. Without the attack automation nothing is blocked (the old behaviour).
 */
export async function preparePsychicTargets(rd) {
    const targeting = targetingOf(rd.power);
    rd.targeting = targeting;
    rd.targetingPlan = null;
    rd.targetPoint = null;
    rd.targetPoint2 = null;
    // the target of the roll dialog is restored (an area has no target actor, but the next choice of the power may be another one)
    if (rd._dialogTargetActor === undefined) rd._dialogTargetActor = rd.targetActor ?? null;
    else rd.targetActor = rd._dialogTargetActor;
    if (targeting.kind === 'self') {
        rd.targetActor = rd.sourceActor;
        rd.targetingPlan = planTargets({ targeting });
        return true;
    }
    if (!autoCombatEnabled()) return true;

    const sourceToken = tokenOf(rd.sourceActor);
    const targeted = game.user.targets?.size === 1 ? [...game.user.targets][0] : null;
    let point = null;
    let exitPoint = null;
    let confirmedManual = false;
    const build = (p, maxRange = Number(rd.maxRange) || 0) => {
        const destination = p ?? targeted?.center ?? null;
        return {
            targeting,
            target: targeted?.actor ? { id: targeted.actor.uuid, name: targeted.actor.name } : null,
            point: p,
            distance: sourceToken && destination ? metres(sourceToken.center, destination) : null,
            maxRange,
            los: sourceToken && destination ? lineOfSight(sourceToken.center, destination) : 'unknown',
            isGM: game.user.isGM,
            opposed: !!rd.power?.system?.target?.isOpposed,
        };
    };
    if (targeting.kind === 'blast') {
        // the centre is chosen on the map and confirmed (a targeted token is only the preset); the area has no target actor
        rd.blastRadius = null;
        let radius = previewRadius(targeting, rd.pr);
        // no fixed radius: the psyker enters it (up to the maximum of the data if there is one); nothing is assumed
        const max = previewRadius(targeting, rd.pr, targeting.radiusMax);
        if (radius === null && (targeting.radius === null || targeting.radius === undefined || targeting.radius === '')) {
            const hint = max ? `Radius of the area in metres (at most ${max} m):` : 'The data of this power has no radius. Radius of the area in metres:';
            const entered = await foundry.applications.api.DialogV2.prompt({
                window: { title: `${rd.power.name}: radius` },
                content: `<p>${hint}</p><div class="form-group"><label>Radius (m)</label><input type="number" name="radius" min="0.5" ${max ? `max="${max}"` : ''} step="0.5" autofocus /></div>`,
                ok: { label: 'Continue', callback: (event, button) => Number(button.form.elements.radius.value) },
                rejectClose: false,
                modal: false,
            });
            const check = radiusChoice({ chosen: entered, max });
            if (!check.ok) {
                if (Number.isFinite(entered)) ui.notifications.warn(check.text);
                return false;
            }
            rd.blastRadius = entered;
            radius = entered;
            // the radius is now known (chosen by the psyker, stored with the roll): it is no longer missing data
            targeting.radius = entered;
            targeting.open = targeting.open.filter((o) => o !== 'radius');
        }
        const restoreWindows = minimizeWindows();
        try {
            for (;;) {
                point = await pickPoint({ radius, preset: targeted?.center ?? null });
                if (!point) return false;
                const answer = await confirmPoint(planTargets(build(point, firstRangeOf(targeting, rd))));
                if (answer === null) return false;
                if (answer === 'again') continue;
                confirmedManual = answer === 'manual';
                break;
            }
            rd.targetPoint = point;
            rd.targetActor = null;
            // a second point (exit of a gate): chosen and checked like the first, within the range of the power
            if (targeting.exit) {
                for (;;) {
                    exitPoint = await pickPoint({ radius });
                    if (!exitPoint) return false;
                    const answer = await confirmPoint(planTargets(build(exitPoint)));
                    if (answer === null) return false;
                    if (answer === 'again') continue;
                    confirmedManual = confirmedManual || answer === 'manual';
                    break;
                }
                rd.targetPoint2 = exitPoint;
            }
        } finally {
            restoreWindows();
        }
    }
    const input = build(point, point && targeting.kind === 'blast' ? firstRangeOf(targeting, rd) : undefined);
    if (confirmedManual) input.manual = true;
    let plan = planTargets(input);
    if (plan.blocking) {
        const problems = plan.checks.filter((c) => c.status === 'fail').map((c) => c.text);
        if (game.user.isGM) {
            const manual = await foundry.applications.api.DialogV2.confirm({
                window: { title: `${rd.power.name}: targets` },
                content: `<p>${problems.map((p) => foundry.utils.escapeHTML(p)).join('<br>')}</p><p>Resolve this power <b>manually</b>? The missing checks are then marked as not verified on the card.</p>`,
                rejectClose: false,
                modal: false,
            });
            if (!manual) return false;
            plan = planTargets({ ...input, manual: true });
        } else {
            ui.notifications.warn(`${problems.join(' ')} (${rd.power.name})`);
            return false;
        }
    }
    if (exitPoint) {
        const exitInput = build(exitPoint);
        if (confirmedManual) exitInput.manual = true;
        plan = withExitPoint(plan, planTargets(exitInput), exitPoint);
        if (plan.blocking && !game.user.isGM) {
            ui.notifications.warn(`${plan.checks.filter((c) => c.status === 'fail').map((c) => c.text).join(' ')} (${rd.power.name})`);
            return false;
        }
    }
    rd.targetingPlan = plan;
    return true;
}
