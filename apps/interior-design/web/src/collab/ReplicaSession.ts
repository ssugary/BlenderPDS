import { BaseOperation, DocumentSnapshot, LamportClock, OpId, OpLog, VersionVector } from '@collab3d/core';
import { Change } from './DocumentState';
import { createInteriorDocumentState, InteriorDocumentState, replayInteriorDocumentState } from './DocumentState';
import { NewOperation, Operation } from './Operation';

const keyOf = (id: OpId): string => `${id.siteId}:${id.lamport}`;

function defaultSiteId(): string {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let index = 0; index < bytes.length; index++) {
            bytes[index] = Math.floor(Math.random() * 256);
        }
    }
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `site-${hex}`;
}

/**
 * Glue for one interior-design replica: clock + log + document state. Local edits go
 * through commit(), remote operations through receive(); SyncEngine calls both.
 *
 * <p>Local operations stay "unconfirmed" until the server answers sync_ack. If the
 * server refuses an operation (error frame), rollbackUnconfirmed() drops them and
 * rebuilds the state from the remaining log, so a refused edit does not leave this
 * replica different from the others.
 */
export class ReplicaSession {
    public readonly clock: LamportClock;
    public log: OpLog<Operation> = new OpLog<Operation>();
    public state: InteriorDocumentState = createInteriorDocumentState();

    /** Highest server seq folded into this replica (used as snapshot baseSeq). */
    public highestSeq = 0;

    private readonly pending = new Set<string>();
    private changeListeners: Array<(changes: Change[]) => void> = [];
    private localListeners: Array<(op: Operation) => void> = [];

    public constructor(siteId: string = defaultSiteId()) {
        this.clock = new LamportClock(siteId);
    }

    /** Local edit. It applies immediately and is sent right after by SyncEngine. */
    public commit(newOp: NewOperation): Operation {
        const op = {
            ...newOp,
            id: this.clock.tick(),
            author: this.clock.id,
            deps: []
        } as Operation;

        this.log.append(op);
        this.pending.add(keyOf(op.id));
        this.notify(this.state.apply(op));

        for (const listener of [...this.localListeners]) {
            listener(op);
        }
        return op;
    }

    /** Remote edit (or catch-up replay). Duplicates are dropped and never echoed back. */
    public receive(op: BaseOperation): void {
        const seq = (op as { seq?: unknown }).seq;
        if (typeof seq === 'number' && Number.isFinite(seq)) {
            this.noteSeq(seq);
        }

        const typed = op as Operation;
        if (!this.log.append(typed)) {
            return;
        }

        this.clock.observe(typed.id);
        this.pending.delete(keyOf(typed.id));
        this.notify(this.state.apply(typed));
    }

    /** sync_ack: the server stored this operation, so it may never be rolled back. */
    public confirm(siteId: string, lamport: number): void {
        this.pending.delete(keyOf({ siteId, lamport }));
    }

    public noteSeq(seq: number): void {
        if (Number.isFinite(seq) && seq > this.highestSeq) {
            this.highestSeq = seq;
        }
    }

    /**
     * Drops every operation the server never acknowledged and rebuilds the document from
     * what is left. Returns whether anything was dropped.
     */
    public rollbackUnconfirmed(): boolean {
        if (this.pending.size === 0) {
            return false;
        }

        const kept = this.log.all().filter((op) => !this.pending.has(keyOf(op.id)));
        this.pending.clear();

        const rebuiltLog = new OpLog<Operation>();
        for (const op of kept) {
            rebuiltLog.append(op);
        }
        this.log = rebuiltLog;
        this.state = replayInteriorDocumentState(kept);
        this.notify([{ type: 'reset' }]);
        return true;
    }

    /**
     * Rehydration: replaces the document with the server's snapshot and seeds the
     * version vector, so the following hello asks only for the operations after it.
     * The snapshot state may carry `baseSeq` (our extra field, ignored by
     * DocumentState.restore) so a reconnecting host keeps the snapshot position
     * monotonic when it publishes the next one.
     */
    public restoreSnapshot(snapshot: unknown, versionVector?: VersionVector): void {
        if (typeof snapshot !== 'object' || snapshot === null) {
            return;
        }

        const candidate = snapshot as Partial<DocumentSnapshot> & { baseSeq?: number };
        if (!Array.isArray(candidate.records) || typeof candidate.schemaVersion !== 'number') {
            return;
        }

        this.state.restore({ schemaVersion: candidate.schemaVersion, records: candidate.records });
        if (typeof candidate.baseSeq === 'number' && Number.isFinite(candidate.baseSeq)) {
            this.noteSeq(candidate.baseSeq);
        }
        if (versionVector) {
            this.log.seedFromSnapshot(versionVector);
        }

        for (const record of this.state.all()) {
            this.clock.observe(record.addStamp);
            if (record.removeStamp) {
                this.clock.observe(record.removeStamp);
            }
            for (const field of record.fields.values()) {
                this.clock.observe(field.stamp);
            }
        }

        this.pending.clear();
        this.notify([{ type: 'reset' }]);
    }

    /** Materialisation sent by the host (stamps and tombstones included). */
    public toSnapshot(): DocumentSnapshot {
        return this.state.toSnapshot();
    }

    public onChange(callback: (changes: Change[]) => void): () => void {
        this.changeListeners.push(callback);
        return () => {
            this.changeListeners = this.changeListeners.filter((listener) => listener !== callback);
        };
    }

    public onLocalOp(callback: (op: Operation) => void): void {
        this.localListeners.push(callback);
    }

    public offLocalOp(callback: (op: Operation) => void): void {
        this.localListeners = this.localListeners.filter((listener) => listener !== callback);
    }

    public get pendingCount(): number {
        return this.pending.size;
    }

    private notify(changes: Change[]): void {
        if (changes.length === 0) {
            return;
        }
        for (const listener of [...this.changeListeners]) {
            listener(changes);
        }
    }
}
