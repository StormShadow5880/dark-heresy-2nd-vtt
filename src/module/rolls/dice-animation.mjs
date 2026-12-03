/**
 * The 3D dice (Dice So Nice) are only shown for rolls that are part of a chat message or are shown explicitly. Rolls that the rules evaluate
 * in the background (defence, damage, Fate, checks of the GM client ...) call this so that every roll is seen. Without the module nothing happens.
 * Never awaited by the callers: the game does not wait for the animation, the module queues the rolls itself.
 * Not for rolls that are attached to a chat message (`rolls:` / `toMessage`): they would be shown twice.
 */
export function showDice(roll) {
    try {
        const dice3d = globalThis.game?.dice3d;
        if (!dice3d?.showForRoll || !roll) return;
        // diagnosis (game.dh.debug = true): which roll is shown where
        if (game.dh?.debug) console.debug('Dark Heresy | dice animation', roll.formula, roll.total, new Error().stack?.split('\n')[2]?.trim());
        // synchronize: the other users see the dice as well
        Promise.resolve(dice3d.showForRoll(roll, game.user, true)).catch(() => {});
    } catch {
        // an animation must never stop a roll
    }
}
