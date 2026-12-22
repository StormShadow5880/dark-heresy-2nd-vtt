/**
 * Fade in and fade out of all system windows and menus (the look of the treasure board opening).
 * Opening is CSS (`dh-fade-in` on `.application.dh-ui`, `.dh-guide-modal`, `.dh-clock-menu`); closing needs a moment before the window is removed,
 * so `close()` of the application waits for the fade-out class. Without motion (reduced motion) nothing is delayed.
 */
export const FADE_MS = 220;
const FADE_CLASSES = ['dh-ui', 'dh-guide-modal'];

export const prefersReducedMotion = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

/** Fades an element out and resolves when it is gone from view (used for the menus too) */
export function fadeOut(el, ms = FADE_MS) {
    if (!el || prefersReducedMotion()) return Promise.resolve();
    el.classList.add('is-closing');
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export function registerFade() {
    const App = foundry?.applications?.api?.ApplicationV2;
    if (!App || App.prototype.__dhFade) return;
    const close = App.prototype.close;
    App.prototype.close = async function (options = {}) {
        const el = this.element;
        if (el && !this.__dhClosing && FADE_CLASSES.some((c) => el.classList?.contains(c))) {
            this.__dhClosing = true;
            try { await fadeOut(el); } finally { this.__dhClosing = false; }
            // a window that refuses to close (unsaved changes) must not stay half transparent
            el.classList.remove('is-closing');
        }
        return close.call(this, options);
    };
    App.prototype.__dhFade = true;
}
