/**
 * Heavy (X): bringing existing world and character items up to the compendium data (pure, no Foundry).
 * Only items with a UNIQUE compendium origin (their stored source uuid) are updated. A value that someone entered by hand is protected:
 * any stored value above 0, and an explicit 0 (marked by the flag `heavyManual`, set when a Heavy field is edited on the sheet). An item whose
 * origin is unclear (no source, but its name matches a compendium item with a requirement) is reported and skipped. Running it again changes nothing.
 */
const whole = (v) => Math.max(0, Math.trunc(Number(v)) || 0);
export const TYPES = Object.freeze(['weapon', 'armour']);

/**
 * @param rows [{ id, holder, name, type, sourceUuid, heavy, heavyUnpowered, manual }] items as they are now
 * @param compendium [{ uuid, name, type, heavy, heavyUnpowered }] the compendium items of the system
 * @returns {{ updates, current, protectedManual, unclear }}
 */
export function plan(rows, compendium) {
    const byUuid = new Map(compendium.map((c) => [c.uuid, c]));
    const byName = new Map();
    for (const c of compendium) {
        if (!(whole(c.heavy) || whole(c.heavyUnpowered))) continue;
        const k = `${c.type}:${String(c.name).toLowerCase()}`;
        byName.set(k, [...(byName.get(k) ?? []), c]);
    }
    const out = { updates: [], current: [], protectedManual: [], unclear: [] };
    for (const r of rows) {
        if (!TYPES.includes(r.type)) continue;
        const src = r.sourceUuid ? byUuid.get(r.sourceUuid) : null;
        if (!src) {
            if (byName.has(`${r.type}:${String(r.name).toLowerCase()}`)) out.unclear.push({ id: r.id, holder: r.holder, name: r.name });
            continue;
        }
        const to = { heavy: whole(src.heavy), heavyUnpowered: r.type === 'armour' ? whole(src.heavyUnpowered) : 0 };
        const from = { heavy: whole(r.heavy), heavyUnpowered: whole(r.heavyUnpowered) };
        if (from.heavy === to.heavy && from.heavyUnpowered === to.heavyUnpowered) { out.current.push({ id: r.id, holder: r.holder, name: r.name }); continue; }
        if (!(to.heavy || to.heavyUnpowered)) continue; // the compendium has no requirement: nothing to bring over
        const edited = r.manual || from.heavy > 0 || from.heavyUnpowered > 0;
        if (edited) { out.protectedManual.push({ id: r.id, holder: r.holder, name: r.name, from, to }); continue; }
        out.updates.push({ id: r.id, holder: r.holder, name: r.name, from, to });
    }
    return out;
}

/** A short summary line for the preview */
export const summary = (p) => `${p.updates.length} to update, ${p.current.length} up to date, ${p.protectedManual.length} protected (manual value), ${p.unclear.length} unclear (skipped)`;
