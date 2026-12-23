/**
 * Equipment that offers a TEST (Imperium Maledictum pp. 145-150) (pure data + helpers). The button rolls the DH2 skill that stands for the IM test with the
 * stated modifier through the normal roll dialog; the result is only reported, never invented: no automatic open door, no automatic diagnosis, no bonus the source does not name.
 * IM skills are mapped to the DH2 sheet: Tech (any) -> Tech-Use / Security, Awareness (Sight) -> Awareness, Navigation (Surface) -> Navigate,
 * Presence (Interrogation) -> Interrogation, Dexterity (Lock Picking) -> Security, Medicae -> Medicae.
 * `report`: an extra line that the card adds from the result (Comm Leech: minutes = degrees).
 */
export const TESTS = Object.freeze({
    'comm leech': { skill: 'techUse', modifier: 0, label: 'Tech +0 (listen in, usually up to 3 km)', report: 'leech' },
    diagnostor: { skill: 'medicae', modifier: 0, label: 'Medicae (recognise a human illness; the GM sets the difficulty by rarity)' },
    'excruciator kit': { skill: 'interrogation', modifier: 0, label: 'Presence (Interrogation) on an unwilling prisoner' },
    lascutter: { skill: 'techUse', modifier: 0, label: 'Tech (Engineering): cut through a solid object (the GM sets the difficulty)' },
    magnoculars: { skill: 'awareness', modifier: 0, label: 'Awareness (Sight) at long range' },
    multikey: { skill: 'security', modifier: 0, label: 'Dexterity (Lock Picking) on an imperial lock' },
    'multi compass': { skill: 'navigate', modifier: 0, label: 'Navigation (Surface) in unknown terrain' },
});

export const testSpec = (name) => TESTS[String(name ?? '').trim().toLowerCase()] ?? null;

/** What the Comm Leech reports: listening time in minutes equals the degrees; a failure is noticed by the sender; no invented minimum at 0 degrees */
export function leechReport({ success, dos = 0 }) {
    if (!success) return 'The listening failed: the transmitting side notices the attempt.';
    const minutes = Math.max(0, Math.trunc(Number(dos)) || 0);
    return minutes > 0 ? `Listening in for ${minutes} minute${minutes === 1 ? '' : 's'} (one per degree).` : 'Listening in succeeds, but 0 degrees give no listening time.';
}

/** Monotask Servo-Skull: exactly one function per instance */
export const SKULL_FUNCTIONS = Object.freeze([
    { id: 'light', label: 'Light (like a stablight)' },
    { id: 'loudhailer', label: 'Loudhailer / recorder (voices in the immediate vicinity)' },
    { id: 'medicae', label: 'Medicae +10 in the immediate vicinity' },
    { id: 'auspex', label: 'Auspex for the user at short range' },
    { id: 'combitool', label: 'Combi-tool in the immediate vicinity' },
]);
export const skullFunction = (id) => SKULL_FUNCTIONS.find((f) => f.id === id) ?? null;
/** The function can only be chosen once among the five; null/unknown keeps it unset */
export const chooseSkullFunction = (current, id) => (skullFunction(id) ? { ok: true, value: id } : { ok: false, value: current ?? null });
