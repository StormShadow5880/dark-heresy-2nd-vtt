/**
 * Fields of a character that players do not edit by hand (pure): experience, and the characteristics themselves (initial value, advances, modifier,
 * unnatural bonus). They change through the system's functions (the GM awards experience, advancements are bought in the player tab,
 * the creator writes the start values); only the GM edits the raw fields of the sheet.
 */
const PROTECTED = [/^system\.experience\.(total|used)$/, /^system\.characteristics\.[^.]+\.(base|advance|modifier|unnatural)$/];

export const isProtectedField = (key) => PROTECTED.some((re) => re.test(String(key)));

/** Removes the protected fields from a flat form object; returns the removed keys */
export function stripProtected(flat) {
    const removed = [];
    for (const key of Object.keys(flat ?? {})) {
        if (isProtectedField(key)) { removed.push(key); delete flat[key]; }
    }
    return removed;
}
