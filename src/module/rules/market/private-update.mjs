/** The update object for single records of a named map in the GM-only journal (pure): replace (`==`) written records, delete (`-=`) removed ones. */
export function privateKeyUpdate(systemId, name, entries = {}, remove = []) {
    const base = `flags.${systemId}.${name}`;
    const update = {};
    for (const [k, v] of Object.entries(entries)) {
        if (/[.]/.test(k)) throw new Error(`key with a dot: ${k}`);
        update[`${base}.==${k}`] = v;
    }
    for (const k of remove) {
        if (/[.]/.test(k)) throw new Error(`key with a dot: ${k}`);
        update[`${base}.-=${k}`] = null;
    }
    return update;
}
