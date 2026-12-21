/** The shared hero band of the imperial window skin (scss/ui/_imperial.scss): eagle, small caption, title, subtitle and a free right part. */
export const EAGLE = 'systems/dark-heresy-2nd/images/dossier/card-aquila.webp';
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

/** @param right ready HTML (already escaped by the caller) for the right edge */
export function heroHtml({ title, subtitle = '', caption = 'Dark Maledictum', right = '' }) {
    return `<div class="imp-hero"><img class="imp-eagle" src="${EAGLE}" alt=""><div class="imp-title"><small>${esc(caption)}</small><h1>${esc(title)}</h1>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div>${right ? `<div class="imp-right">${right}</div>` : ''}</div>`;
}
