/**
 * Info symbols of the roll dialogs: instead of a tooltip that appears on hover, the symbol becomes a small triangle; a click slides the text out below the row,
 * a second click folds it in. The open ones are remembered by the dialog (the form is rendered again after every change).
 * Only `.dh-info[data-tooltip]` is converted; all other tooltips stay as they are.
 * @param root {HTMLElement|null}
 * @param open {Set<string>} texts that are open, kept by the caller
 */
export function enhanceInfo(root, open = new Set()) {
    if (!root) return;
    root.querySelectorAll('.dh-info[data-tooltip]').forEach((icon) => {
        const text = String(icon.dataset.tooltip ?? '').trim();
        if (!text) return;
        const host = icon.closest('.dh-field__wrapper, .dh-talents__row, p') ?? icon.parentElement;
        const body = document.createElement('div');
        body.className = 'dh-info-text';
        const inner = document.createElement('div');
        inner.textContent = text;
        body.append(inner);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dh-info-toggle';
        button.setAttribute('aria-label', 'Info');
        const set = (isOpen) => {
            button.setAttribute('aria-expanded', String(isOpen));
            body.classList.toggle('is-open', isOpen);
        };
        button.innerHTML = '<i class="fa-solid fa-caret-right"></i>';
        button.addEventListener('click', (ev) => {
            // inside a label a click would also tick the box
            ev.preventDefault();
            ev.stopPropagation();
            const now = !body.classList.contains('is-open');
            if (now) open.add(text); else open.delete(text);
            set(now);
        });
        set(open.has(text));
        icon.replaceWith(button);
        host.after(body);
    });
}
