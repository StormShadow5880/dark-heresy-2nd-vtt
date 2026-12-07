/**
 * Who may see a roll or a card (pure). The four Foundry roll modes:
 *   publicroll  everyone
 *   gmroll      the GMs and the one who rolls
 *   blindroll   the GMs only (the roller does not see it unless a GM)
 *   selfroll    the one who rolls only
 * The result is what a chat message needs: `whisper` (user ids, or null = public) and `blind`.
 * All results of one group test (single rolls, summary, later changes of the card) must use the SAME data.
 */
export const ROLL_MODES = ['publicroll', 'gmroll', 'blindroll', 'selfroll'];

export function visibilityOf(mode, { authorId, gmIds = [] } = {}) {
    switch (mode) {
        case 'gmroll':
            return { whisper: [...new Set([...gmIds, authorId])], blind: false };
        case 'blindroll':
            return { whisper: [...new Set(gmIds)], blind: true };
        case 'selfroll':
            return { whisper: [authorId], blind: false };
        case 'publicroll':
            return { whisper: null, blind: false };
        default:
            // an unknown mode must not make a hidden test public: only the GMs and the roller
            return { whisper: [...new Set([...gmIds, authorId])], blind: false };
    }
}

/** May this user see a message with this visibility? (Foundry shows a whisper to its recipients and its author only, not to every GM) */
export const mayView = (visibility, { userId, authorId }) => !visibility.whisper || visibility.whisper.includes(userId) || userId === authorId;
