/** Text through translation keys (lang/en.json, lang/de.json); without Foundry (tests) the key itself comes back */
export function tr(key, data) {
    const i18n = globalThis.game?.i18n;
    if (!i18n?.localize) return key;
    return data ? i18n.format(key, data) : i18n.localize(key);
}
