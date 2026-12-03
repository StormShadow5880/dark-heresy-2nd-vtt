/**
 * Foundry side of the targets of a psychic power (rules/psychic-targeting.mjs): measures the distance and the line of sight, lets the
 * psyker pick the centre of an area on the map, and asks the GM before an unverified (manual) resolution. Runs BEFORE the Focus Power Test.
 */
import { autoCombatEnabled } from '../actions/combat-resolution-manager.mjs';
import { planTargets, targetingOf } from '../rules/psychic-targeting.mjs';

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
function previewRadius(targeting, pr) {
    if (targeting.radius === null || targeting.radius === undefined || targeting.radius === '') return null;
    try {
        const roll = new Roll(String(targeting.radius).replace(/@pr/g, String(pr ?? 0)));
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
    let confirmedManual = false;
    const build = (p) => {
        const destination = p ?? targeted?.center ?? null;
        return {
            targeting,
            target: targeted?.actor ? { id: targeted.actor.uuid, name: targeted.actor.name } : null,
            point: p,
            distance: sourceToken && destination ? metres(sourceToken.center, destination) : null,
            maxRange: Number(rd.maxRange) || 0,
            los: sourceToken && destination ? lineOfSight(sourceToken.center, destination) : 'unknown',
            isGM: game.user.isGM,
            opposed: !!rd.power?.system?.target?.isOpposed,
        };
    };
    if (targeting.kind === 'blast') {
        // the centre is chosen on the map and confirmed (a targeted token is only the preset); the area has no target actor
        rd.blastRadius = null;
        let radius = previewRadius(targeting, rd.pr);
        // no radius anywhere in the data of the power (not even a dice formula): the psyker enters it, nothing is assumed
        if (radius === null && (targeting.radius === null || targeting.radius === undefined || targeting.radius === '')) {
            const entered = await foundry.applications.api.DialogV2.prompt({
                window: { title: `${rd.power.name}: radius` },
                content: '<p>The data of this power has no radius. Radius of the area in metres:</p><div class="form-group"><label>Radius (m)</label><input type="number" name="radius" min="0.5" step="0.5" autofocus /></div>',
                ok: { label: 'Continue', callback: (event, button) => Number(button.form.elements.radius.value) },
                rejectClose: false,
                modal: false,
            });
            if (!Number.isFinite(entered) || entered <= 0) return false;
            rd.blastRadius = entered;
            radius = entered;
            // the radius is now known (entered by the psyker, stored with the roll): it is no longer missing data
            targeting.radius = entered;
            targeting.open = targeting.open.filter((o) => o !== 'radius');
        }
        for (;;) {
            point = await pickPoint({ radius, preset: targeted?.center ?? null });
            if (!point) return false;
            const answer = await confirmPoint(planTargets(build(point)));
            if (answer === null) return false;
            if (answer === 'again') continue;
            confirmedManual = answer === 'manual';
            break;
        }
        rd.targetPoint = point;
        rd.targetActor = null;
    }
    const input = build(point);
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
    rd.targetingPlan = plan;
    return true;
}
