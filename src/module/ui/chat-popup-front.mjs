/**
 * The pop-up of a new chat message (#chat-notifications) lives inside containers of the interface; its own z-index cannot lift it above
 * the windows (sheets, dialogs) when one of these containers is below them. While the pop-up shows a message, the ancestors that form a
 * stacking context get the class dh-chat-lift (z-index above the windows); afterwards the class is removed again.
 */
const LIFT = 'dh-chat-lift';

export function updateChatPopupLift() {
    const pop = document.getElementById('chat-notifications');
    if (!pop) return;
    const showing = !!pop.querySelector('.chat-message');
    const chain = [pop];
    for (let e = pop.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) chain.push(e);
    for (const e of chain) {
        const style = getComputedStyle(e);
        const stacks = e === pop || (style.position !== 'static' && style.zIndex !== 'auto') || style.opacity !== '1' || style.transform !== 'none' || style.filter !== 'none' || style.isolation === 'isolate' || style.contain.includes('paint');
        e.classList.toggle(LIFT, showing && stacks);
    }
}

export function initChatPopupFront() {
    const attach = () => {
        const pop = document.getElementById('chat-notifications');
        if (!pop) return false;
        new MutationObserver(() => updateChatPopupLift()).observe(pop, { childList: true, subtree: true });
        updateChatPopupLift();
        return true;
    };
    if (!attach()) Hooks.once('renderChatLog', () => setTimeout(attach, 0));
    Hooks.on('createChatMessage', () => setTimeout(updateChatPopupLift, 50));
}
