/**
 * DOM helpers of the compact attack window (no rules): the weapon tags that fit next to each other, and the place of the two-weapon switch.
 * Pure part: `fitCount`. The rest works on a root element (the window or a test page).
 */

/**
 * How many tags fit in one row of `available` pixels. When not all fit, room for the "+N" button (`moreWidth`) is kept. No tag is cut.
 * @param widths the widths of the tags in order
 */
export function fitCount(widths = [], available = 0, moreWidth = 0, gap = 4) {
    if (!widths.length) return 0;
    const total = widths.reduce((a, w) => a + w, 0) + gap * (widths.length - 1);
    if (total <= available) return widths.length;
    let used = 0;
    let n = 0;
    for (let i = 0; i < widths.length; i++) {
        const next = used + widths[i] + (i ? gap : 0);
        if (next + gap + moreWidth > available) break;
        used = next;
        n = i + 1;
    }
    return n;
}

/** Shows as many tags as fit in the row, the rest sits behind "+N" (title = the names; the button opens the detail list) */
export function fitTags(root) {
    const wrap = root?.querySelector?.('[data-tags]');
    const row = wrap?.querySelector('.dm-tags__row');
    if (!row) return;
    const tags = [...row.querySelectorAll('.dm-tag[data-tag]')];
    const more = row.querySelector('.dm-tag--more');
    if (!tags.length || !more) return;
    const label = more.querySelector('span');
    tags.forEach((t) => { t.hidden = false; });
    more.hidden = false;
    if (label) label.textContent = String(tags.length);
    const available = row.clientWidth;
    if (!available) return;
    const gap = parseFloat(getComputedStyle(row).columnGap) || 4;
    const n = fitCount(tags.map((t) => t.getBoundingClientRect().width), available, more.getBoundingClientRect().width, gap);
    tags.forEach((t, i) => { t.hidden = i >= n; });
    const rest = tags.slice(n);
    more.hidden = rest.length === 0;
    if (label) label.textContent = String(rest.length);
    more.title = rest.map((t) => t.textContent.trim()).join(', ');
    if (!rest.length) wrap.querySelector('.dm-tags__detail')?.setAttribute('hidden', '');
}

/** Refits when the card changes its width (window size, panel, UI scale). Returns the observer so that it can be disconnected. */
export function observeTags(root) {
    if (typeof ResizeObserver === 'undefined') return null;
    const target = root?.querySelector?.('.dm-card__text');
    if (!target) return null;
    const observer = new ResizeObserver(() => fitTags(root));
    observer.observe(target);
    return observer;
}

/** The detail list of all tags (button "+N") */
export function toggleTagDetail(root, force = null) {
    const wrap = root?.querySelector?.('[data-tags]');
    const detail = wrap?.querySelector('.dm-tags__detail');
    const more = wrap?.querySelector('.dm-tag--more');
    if (!detail || !more) return false;
    const open = force === null ? detail.hasAttribute('hidden') : !!force;
    if (open) detail.removeAttribute('hidden'); else detail.setAttribute('hidden', '');
    more.setAttribute('aria-expanded', String(open));
    return open;
}

/**
 * The two-weapon switch (the original block with its fields) moves to the slot below the weapon card. The block exists once: the nodes are moved, not copied,
 * so there is still one input for each value.
 */
export function placeTwoWeapon(root) {
    const slot = root?.querySelector?.('.dm-twoweapon-slot');
    const block = root?.querySelector?.('.dh-twoweapon');
    if (!slot || !block || block.parentNode === slot) return false;
    slot.appendChild(block);
    return true;
}
