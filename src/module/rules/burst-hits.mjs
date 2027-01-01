/**
 * Additional hits of a burst from the degrees of success (pure). `extra` are degrees that count ONLY for the number of hits
 * (Fluid Action: one extra degree on a successful Semi-Auto Burst). They never change the degrees of the test itself
 * (opposed tests, damage, critical effects and every other use of the degrees stay as rolled).
 */
export const additionalBurstHits = (ruleDos, extra = 0) => Math.max(0, Math.floor((Math.max(0, Number(ruleDos) || 0) + Math.max(0, Number(extra) || 0) - 1) / 2));
