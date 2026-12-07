/**
 * Coordination of the GM windows (no Foundry code: everything comes in through `env`, so two clients are tested on a fake network).
 *
 * env: clientId, userId, isGM(), now(), emit(message), ledger: {read(): object, write(object): Promise}, warn(text)
 * Messages: {kind:'presence'|'bye'|'hello'|'ack', ...}. Requests carry `opId`; the executor answers every request with an ack, the sender
 * sends again until the ack arrives (so a request that fell between two executors is not lost) - the ledger makes repeats harmless.
 */
import { PRESENCE_TTL_MS, beginOperation, electExecutor, finishOperation, resolveUnclear, unclearOperations } from '../rules/operations.mjs';

export function createExecutor(env, { resendMs = 4000, resends = 3 } = {}) {
    const clients = new Map();
    const startedAt = env.now();
    const pending = new Map();
    const inFlight = new Set();
    let queue = Promise.resolve();
    const serial = (fn) => (queue = queue.then(fn, fn));

    const self = () => ({ clientId: env.clientId, userId: env.userId, startedAt, seenAt: env.now(), isGM: env.isGM() });
    const announce = (hello = false) => env.isGM() && env.emit({ kind: hello ? 'hello' : 'presence', client: self() });

    const executor = {
        /** Called by the socket listener with every message of the channel */
        handle(message) {
            if (!message) return;
            if (message.kind === 'presence' || message.kind === 'hello') {
                clients.set(message.client.clientId, { ...message.client, seenAt: env.now() });
                if (message.kind === 'hello') announce();
            } else if (message.kind === 'bye') clients.delete(message.clientId);
            else if (message.kind === 'ack') pending.delete(message.opId);
        },
        start() {
            announce(true);
        },
        heartbeat() {
            announce();
        },
        bye() {
            if (env.isGM()) env.emit({ kind: 'bye', clientId: env.clientId });
        },
        executorId() {
            const all = [...clients.values()].filter((c) => c.clientId !== env.clientId);
            if (env.isGM()) all.push(self());
            return electExecutor(all, env.now(), PRESENCE_TTL_MS);
        },
        isExecutor() {
            return env.isGM() && this.executorId() === env.clientId;
        },

        /** Executor side: confirms that a request arrived (before it is executed) */
        acknowledge(message) {
            if (message?.opId && this.isExecutor()) env.emit({ kind: 'ack', opId: message.opId });
        },

        /**
         * Sender side: sends a request and sends it again until an executor confirms. Returns when confirmed or given up.
         * (an executor that is the sender itself should run the operation directly instead)
         */
        async send(message) {
            pending.set(message.opId, true);
            for (let i = 0; i <= resends; i++) {
                env.emit(message);
                await env.wait(resendMs);
                if (!pending.has(message.opId)) return { confirmed: true };
            }
            pending.delete(message.opId);
            env.warn('unconfirmed');
            return { confirmed: false };
        },

        /**
         * Runs an operation once. Only the executor runs; the same id is never run twice (ledger), never in parallel.
         * @returns {Promise<{status: string, result?: any}>} status: done | duplicate | running | unclear | skipped | failed
         */
        async runOnce(op, fn) {
            if (!this.isExecutor()) return { status: 'skipped' };
            if (inFlight.has(op.id)) return { status: 'running' };
            inFlight.add(op.id);
            try {
                return await serial(async () => {
                    const started = beginOperation(env.ledger.read(), { ...op, by: env.clientId, at: env.now() });
                    if (started.status === 'done') return { status: 'duplicate' };
                    if (started.status !== 'start') return { status: started.status };
                    await env.ledger.write(started.ledger);
                    let result;
                    try {
                        result = await fn();
                    } catch (error) {
                        await env.ledger.write(finishOperation(env.ledger.read(), op.id, { ok: false, at: env.now(), note: String(error?.message ?? error) }));
                        return { status: 'failed', error };
                    }
                    // a flow that reports a refusal or a clean failure did not book: the id may be used again
                    const booked = !(result && ['refused', 'failed'].includes(result.status));
                    await env.ledger.write(finishOperation(env.ledger.read(), op.id, { ok: booked, at: env.now() }));
                    return { status: 'done', result };
                });
            } finally {
                inFlight.delete(op.id);
            }
        },

        unclear() {
            return unclearOperations(env.ledger.read(), env.now());
        },
        async resolve(id, decision, by) {
            await env.ledger.write(resolveUnclear(env.ledger.read(), id, decision, { at: env.now(), by }));
        },
    };
    return executor;
}
