/**
 * Which GM window executes shared work (bookings, transfers, automatic condition effects) and whether an operation already ran.
 * The logic is in gm-executor-core.mjs (tested on a fake network); this file connects it to Foundry: socket, the world setting that holds
 * the ledger of operation ids, a heartbeat and the warning about unclear operations.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { createExecutor } from './gm-executor-core.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const SETTING = 'operationLedger';
let core = null;

/** Called once at the start (init): the ledger setting */
export function registerExecutorSetting() {
    game.settings.register(SYSTEM_ID, SETTING, { scope: 'world', config: false, type: Object, default: {} });
}

function build() {
    const clientId = foundry.utils.randomID(16);
    return createExecutor({
        clientId,
        userId: game.user.id,
        isGM: () => !!game.user?.isGM,
        now: () => Date.now(),
        emit: (message) => game.socket.emit(SOCKET, message),
        ledger: {
            read: () => foundry.utils.deepClone(game.settings.get(SYSTEM_ID, SETTING) ?? {}),
            write: (ledger) => game.settings.set(SYSTEM_ID, SETTING, ledger),
        },
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        warn: () => ui.notifications.warn(tr('DH2.Executor.Unconfirmed')),
    });
}

/** At `ready`: listens, announces this window (GM only) and keeps the heartbeat */
export function registerExecutor() {
    core = build();
    game.socket.on(SOCKET, (data) => {
        core.handle(data);
        core.acknowledge(data);
    });
    if (!game.user.isGM) return;
    core.start();
    setInterval(() => core.heartbeat(), 5000);
    window.addEventListener('beforeunload', () => core.bye());
    // an operation that was started and never finished is reported, never repeated by itself
    setTimeout(() => warnUnclear(), 8000);
}

export function warnUnclear() {
    if (!core?.isExecutor()) return;
    const n = core.unclear().length;
    if (n) ui.notifications.warn(tr('DH2.Executor.UnclearWarning', { n }));
}

/** This window executes the shared work (not just "this user": a second window of the same GM does not) */
/* before the coordination runs (start of the world): the active GM of Foundry */
export const isExecutor = () => (core ? core.isExecutor() : !!game.user?.isGM && game.users.activeGM?.id === game.user.id);
/** Runs an operation once (id!). Returns {status}. */
export const runOnce = (op, fn) => core.runOnce(op, fn);
/** A player (or a second GM window) asks the executor; sent again until it confirms */
export const sendRequest = (message) => core.send(message);
export const unclearOperations = () => core?.unclear() ?? [];
export const resolveOperation = (id, decision) => core.resolve(id, decision, game.user.name);
export const hasGM = () => !!game.users.activeGM;
