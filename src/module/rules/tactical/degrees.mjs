/**
 * Degrees for the tactical actions (pure). The shown degrees (`dos`) and the rule degrees (`ruleDos` = shown + 1 on a success, rules/degrees.mjs)
 * are different numbers; the tables of the actions use the RULE degrees of the FINAL result. A failure never gets a degree.
 * Unnatural (X) adds ceil(X / 2) degrees to a SUCCESSFUL test of that characteristic (Core Rulebook p. 139); the project does not add them in
 * Acolyte#rollCheck, so the tactical actions add them here, once, and report the parts separately.
 */
import { toRuleDegrees } from '../degrees.mjs';

export const unnaturalDegrees = (x) => Math.ceil(Math.max(0, Number(x) || 0) / 2);

/**
 * @param check { success, dos, ruleDos? } the result of the test
 * @param opts { unnatural: X of the characteristic of the test, extra: other fixed degrees (Infused Knowledge +1) }
 * @returns {{ success, shown, base, bonus, rule }} base = rule degrees of the roll, bonus = Unnatural + extra, rule = what the tables use
 */
export function ruleDegreesOf(check, { unnatural = 0, extra = 0 } = {}) {
    if (!check?.success) return { success: false, shown: 0, base: 0, bonus: 0, rule: 0 };
    const shown = Math.max(0, Number(check.dos) || 0);
    const base = Number.isFinite(Number(check.ruleDos)) && check.ruleDos !== undefined && check.ruleDos !== null ? Number(check.ruleDos) : toRuleDegrees(shown);
    const bonus = unnaturalDegrees(unnatural) + Math.max(0, Number(extra) || 0);
    return { success: true, shown, base, bonus, rule: base + bonus };
}

/** The effect level of a number of rule degrees: 1-2 -> 1, 3-4 -> 2, 5 or more -> 3, none -> 0 */
export const tierOf = (ruleDegrees) => {
    const n = Math.floor(Number(ruleDegrees) || 0);
    return n >= 5 ? 3 : n >= 3 ? 2 : n >= 1 ? 1 : 0;
};

/** The sentence for the chat: shown degrees, rule degrees and the level are three different numbers */
export const degreesLine = (d, tier) => `Degrees shown ${d.shown}, rule degrees ${d.rule}${d.bonus ? ` (roll ${d.base} + ${d.bonus} bonus)` : ''}, effect level ${tier}`;
