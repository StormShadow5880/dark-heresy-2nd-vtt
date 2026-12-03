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

/** The psyker clicks the centre of the area on the map (Escape cancels); a circle shows the area when its radius is known */
export function pickPoint({ radius = null } = {}) {
    return new Promise((resolve) => {
        const px = radius ? (radius * canvas.dimensions.size) / canvas.dimensions.distance : 0;
        const preview = new PIXI.Graphics();
        canvas.interface.addChild(preview);
        const at = (ev) => {
            const p = ev.getLocalPosition?.(canvas.stage) ?? ev.data.getLocalPosition(canvas.stage);
            const s = canvas.grid.getSnappedPoint ? canvas.grid.getSnappedPoint(p, { mode: CONST.GRID_SNAPPING_MODES?.CENTER ?? 1 }) : p;
            return { x: Math.round(s.x), y: Math.round(s.y) };
        };
        const move = (ev) => {
            const p = at(ev);
            preview.clear().lineStyle(2, 0xd8b66a, 0.9).beginFill(0xa02020, 0.25);
            preview.drawCircle(p.x, p.y, px || canvas.dimensions.size / 2);
            preview.endFill();
        };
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
        };
        canvas.stage.on('pointermove', move);
        canvas.stage.on('pointerdown', click);
        window.addEventListener('keydown', key, true);
        ui.notifications.info('Click the centre of the area on the map (Escape cancels).');
    });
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
    if (targeting.kind === 'self') {
        rd.targetActor = rd.sourceActor;
        rd.targetingPlan = planTargets({ targeting });
        return true;
    }
    if (!autoCombatEnabled()) return true;

    const sourceToken = tokenOf(rd.sourceActor);
    const targeted = game.user.targets?.size === 1 ? [...game.user.targets][0] : null;
    let point = null;
    if (targeting.kind === 'blast' && !targeted) {
        point = await pickPoint({ radius: previewRadius(targeting, rd.pr) });
        rd.targetPoint = point;
    }
    const destination = point ?? targeted?.center ?? null;
    const input = {
        targeting,
        target: targeted?.actor ? { id: targeted.actor.uuid, name: targeted.actor.name } : null,
        point,
        distance: sourceToken && destination ? metres(sourceToken.center, destination) : null,
        maxRange: Number(rd.maxRange) || 0,
        los: sourceToken && destination ? lineOfSight(sourceToken.center, destination) : 'unknown',
        isGM: game.user.isGM,
        opposed: !!rd.power?.system?.target?.isOpposed,
    };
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
