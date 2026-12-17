import { BaseOperation, LamportClock, OpId, OpLog } from '@collab3d/core';
import { NewOperation, Operation } from './operations';

const keyOf = (id: OpId): string => `${id.siteId}:${id.lamport}`;

const siteId = (): string =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);

/**
 * The app-owned half of a replica: a clock and the operation log.
 *
 * There is deliberately no `DocumentState` here. The framework's document is a record
 * table merged last-writer-wins, and a chess position is not a value — it is the fold of an
 * ordered move list, rebuilt by `replay()`. That is exactly the mismatch documented for
 * this instance, and the reason the log is the only state kept.
 *
 * The class also closes the framework's missing rejection path (debt B2) for this app: an
 * operation is *unconfirmed* until its `sync_ack` arrives, and an `error` frame drops every
 * operation that was never acknowledged, then rebuilds the log. Without that, a refused
 * move would stay on the board locally until a reconnect.
 */
export class ReplicaSession
{
    public readonly clock: LamportClock;
    public log = new OpLog<Operation>();

    private operations: Operation[] = [];
    private unconfirmed = new Set<string>();
    private changeListeners: Array<(reset: boolean) => void> = [];
    private localListeners: Array<(op: Operation) => void> = [];
    private errorListeners: Array<(code: string) => void> = [];

    public constructor(id: string = siteId())
    {
        this.clock = new LamportClock(id);
    }

    /** The log in insertion order: local optimistically, remote as they arrive. */
    public get all(): readonly Operation[]
    {
        return this.operations;
    }

    /** Local edit. It applies at once and goes to the server shortly after. */
    public commit(input: NewOperation): Operation
    {
        const operation = {
            ...input,
            id: this.clock.tick(),
            author: this.clock.id,
            deps: []
        } as Operation;

        this.operations.push(operation);
        this.log.append(operation);
        this.unconfirmed.add(keyOf(operation.id));

        this.notify(false);
        for (const listener of [...this.localListeners])
            listener(operation);

        return operation;
    }

    /** Remote edit. Duplicates are dropped by the log and never echoed back. */
    public receive(operation: BaseOperation): void
    {
        const typed = operation as Operation;
        if (!this.log.append(typed))
            return;

        this.clock.observe(typed.id);
        this.operations.push(typed);
        this.unconfirmed.delete(keyOf(typed.id));
        this.notify(false);
    }

    /** `sync_ack`: the server stored this operation, so it may never be rolled back. */
    public confirm(siteId: string, lamport: number): void
    {
        this.unconfirmed.delete(`${siteId}:${lamport}`);
    }

    /**
     * Drops every operation the server never acknowledged and rebuilds the log from what
     * is left. Returns whether anything was dropped, so the caller can avoid a redraw.
     */
    public rollbackUnconfirmed(): boolean
    {
        if (this.unconfirmed.size === 0)
            return false;

        this.operations = this.operations.filter((op) => !this.unconfirmed.has(keyOf(op.id)));
        this.unconfirmed.clear();

        const rebuilt = new OpLog<Operation>();
        for (const op of this.operations)
            rebuilt.append(op);
        this.log = rebuilt;

        this.notify(true);
        return true;
    }

    /** `{type:"error", code}` from the server: surfaced to the UI, never swallowed. */
    public onServerError(listener: (code: string) => void): () => void
    {
        this.errorListeners.push(listener);
        return () => { this.errorListeners = this.errorListeners.filter((l) => l !== listener); };
    }

    public failWith(code: string): void
    {
        for (const listener of [...this.errorListeners])
            listener(code);
    }

    /** The board redraws here; `reset` means "do not trust the previous rendering". */
    public onChange(listener: (reset: boolean) => void): () => void
    {
        this.changeListeners.push(listener);
        return () => { this.changeListeners = this.changeListeners.filter((l) => l !== listener); };
    }

    /** SyncEngine subscribes here; remote operations must NOT fire it (no echo). */
    public onLocalOp(listener: (op: Operation) => void): void
    {
        this.localListeners.push(listener);
    }

    public offLocalOp(listener: (op: Operation) => void): void
    {
        this.localListeners = this.localListeners.filter((l) => l !== listener);
    }

    /**
     * For tests and for the first render: drop what is not in the log anymore. The board
     * itself is always derived, so this only trims memory.
     */
    public get pending(): number
    {
        return this.unconfirmed.size;
    }

    private notify(reset: boolean): void
    {
        for (const listener of [...this.changeListeners])
            listener(reset);
    }
}
