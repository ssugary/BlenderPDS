import { describe, expect, it } from 'vitest';
import { SyncEngine, Transport } from '@collab3d/core';
import { PresenceService } from '../collab/PresenceService';
import { ReplicaSession } from '../collab/ReplicaSession';
import { buildSnapshotEnvelope, checksumOfState, INTERIOR_APP_TYPE } from '../collab/SceneSnapshot';
import { finishOf, itemById, itemsOf, roomOf, transformOf } from '../collab/interiorState';
import { isOperation } from '../collab/validate';
import { AddItemCommand } from '../command/AddItemCommand';
import { CommandManager } from '../command/CommandManager';
import { DeleteItemCommand } from '../command/DeleteItemCommand';
import { FinishCommand } from '../command/FinishCommand';
import { RoomCommand } from '../command/RoomCommand';
import { TransformCommand } from '../command/TransformCommand';
import { DEFAULT_ROOM } from '../collab/interiorState';

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
}

class LoopbackTransport implements Transport {
    public peer: LoopbackTransport | null = null;
    public readonly inbox: unknown[] = [];

    private readonly messageHandlers: Array<(data: any) => void> = [];
    private readonly closeHandlers: Array<() => void> = [];

    public send(data: any): void {
        this.peer?.inbox.push(clone(data));
    }

    public onMessage(callback: (data: any) => void): void {
        this.messageHandlers.push(callback);
    }

    public offMessage(callback: (data: any) => void): void {
        const index = this.messageHandlers.indexOf(callback);
        if (index >= 0) {
            this.messageHandlers.splice(index, 1);
        }
    }

    public onClose(callback: () => void): void {
        this.closeHandlers.push(callback);
    }

    public offClose(callback: () => void): void {
        const index = this.closeHandlers.indexOf(callback);
        if (index >= 0) {
            this.closeHandlers.splice(index, 1);
        }
    }

    public close(): void {
        this.closeHandlers.forEach((callback) => callback());
    }

    public deliver(): number {
        let delivered = 0;
        while (this.inbox.length > 0) {
            const message = this.inbox.shift();
            this.messageHandlers.forEach((callback) => callback(message));
            delivered++;
        }
        return delivered;
    }
}

function pair(): [LoopbackTransport, LoopbackTransport] {
    const left = new LoopbackTransport();
    const right = new LoopbackTransport();
    left.peer = right;
    right.peer = left;
    return [left, right];
}

function settle(left: LoopbackTransport, right: LoopbackTransport): void {
    for (let round = 0; round < 20; round++) {
        const delivered = left.deliver() + right.deliver();
        if (delivered === 0) {
            return;
        }
    }
    throw new Error('the transports never went quiet');
}

function connect(left: ReplicaSession, right: ReplicaSession, l: LoopbackTransport, r: LoopbackTransport): void {
    const leftEngine = new SyncEngine(left, l, { policy: { validateOperation: isOperation } });
    const rightEngine = new SyncEngine(right, r, { policy: { validateOperation: isOperation } });
    leftEngine.start();
    rightEngine.start();
    settle(l, r);
}

/** Deterministic comparison of the whole document (records sorted by id). */
function fingerprint(replica: ReplicaSession): string {
    const snapshot = replica.toSnapshot();
    const records = [...snapshot.records].sort((a, b) => a.id.localeCompare(b.id));
    return JSON.stringify({ schemaVersion: snapshot.schemaVersion, records });
}

const TRANSFORM = {
    position: [0, 0, 0] as [number, number, number],
    rotation: [0, 0, 0] as [number, number, number],
    scale: [1, 1, 1] as [number, number, number]
};

describe('duas réplicas do design de interiores', () => {
    it('convergem ao adicionar, mover, girar, redimensionar, mudar acabamento, excluir e reviver', () => {
        const left = new ReplicaSession('site-a');
        const right = new ReplicaSession('site-b');
        const [l, r] = pair();
        connect(left, right, l, r);

        left.commit({
            kind: 'add_item',
            itemId: 'item-1',
            catalogId: 'sofa',
            transform: TRANSFORM,
            finish: { color: '#8c7b6b', materialId: 'fabric' }
        });
        settle(l, r);

        expect(itemById(right.state, 'item-1')?.catalogId).toBe('sofa');
        expect(fingerprint(left)).toBe(fingerprint(right));

        right.commit({
            kind: 'set_transform',
            itemId: 'item-1',
            transform: { position: [1.2, 0, -0.4], rotation: [0, 1.5708, 0], scale: [1.2, 1, 1.2] }
        });
        settle(l, r);
        expect(itemById(left.state, 'item-1')?.transform.position).toEqual([1.2, 0, -0.4]);
        expect(itemById(left.state, 'item-1')?.transform.rotation[1]).toBeCloseTo(1.5708);
        expect(fingerprint(left)).toBe(fingerprint(right));

        left.commit({ kind: 'set_finish', itemId: 'item-1', color: '#336699', materialId: 'lacquer' });
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.finish).toEqual({ color: '#336699', materialId: 'lacquer' });
        expect(fingerprint(left)).toBe(fingerprint(right));

        right.commit({
            kind: 'set_room',
            width: 7,
            depth: 5,
            height: 3,
            wallColor: '#ffffff',
            floorColor: '#aa9966',
            floorMaterialId: 'dark_wood'
        });
        settle(l, r);
        expect(roomOf(left.state)).toEqual({
            width: 7,
            depth: 5,
            height: 3,
            wallColor: '#ffffff',
            floorColor: '#aa9966',
            floorMaterialId: 'dark_wood'
        });
        expect(fingerprint(left)).toBe(fingerprint(right));

        left.commit({ kind: 'remove_item', itemId: 'item-1' });
        settle(l, r);
        expect(itemById(left.state, 'item-1')).toBeNull();
        expect(itemById(right.state, 'item-1')).toBeNull();
        expect(left.state.get('item-1')?.deleted).toBe(true);
        expect(right.state.get('item-1')?.deleted).toBe(true);
        expect(fingerprint(left)).toBe(fingerprint(right));

        // Revive: a newer add_item brings the tombstoned item back.
        left.commit({
            kind: 'add_item',
            itemId: 'item-1',
            catalogId: 'sofa',
            transform: { position: [-1, 0, 1], rotation: [0, 0, 0], scale: [1, 1, 1] },
            finish: { color: '#112233', materialId: 'metal' }
        });
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.transform.position).toEqual([-1, 0, 1]);
        expect(itemById(right.state, 'item-1')?.finish.materialId).toBe('metal');
        expect(fingerprint(left)).toBe(fingerprint(right));
    });

    it('escritas concorrentes em campos diferentes convergem (LWW por campo)', () => {
        const left = new ReplicaSession('site-a');
        const right = new ReplicaSession('site-b');
        const [l, r] = pair();
        connect(left, right, l, r);

        left.commit({
            kind: 'add_item',
            itemId: 'item-1',
            catalogId: 'lamp',
            transform: TRANSFORM,
            finish: { color: '#f4d35e', materialId: 'metal' }
        });
        settle(l, r);

        // Concurrent: one changes the transform, the other changes only the finish (two fields).
        left.commit({
            kind: 'set_transform',
            itemId: 'item-1',
            transform: { position: [2, 0, 2], rotation: [0, 0, 0], scale: [1, 1, 1] }
        });
        right.commit({ kind: 'set_finish', itemId: 'item-1', color: '#000000', materialId: 'glass' });

        for (let round = 0; round < 4; round++) {
            settle(l, r);
        }

        expect(fingerprint(left)).toBe(fingerprint(right));
        expect(itemById(left.state, 'item-1')?.transform.position).toEqual([2, 0, 2]);
        expect(itemById(left.state, 'item-1')?.finish).toEqual({ color: '#000000', materialId: 'glass' });
        expect(transformOf(left.state.get('item-1')!).position).toEqual([2, 0, 2]);
        expect(finishOf(left.state.get('item-1')!).materialId).toBe('glass');
    });

    it('snapshot tem appType e checksum canônico e reidrata uma réplica nova', async () => {
        const left = new ReplicaSession('site-a');
        left.commit({
            kind: 'add_item',
            itemId: 'item-1',
            catalogId: 'bed',
            transform: TRANSFORM,
            finish: { color: '#b8a9c9', materialId: 'fabric' }
        });
        left.commit({ kind: 'set_finish', itemId: 'item-1', color: '#203040', materialId: 'lacquer' });
        left.commit({ kind: 'remove_item', itemId: 'item-2' }); // no record: ignored locally
        left.commit({
            kind: 'add_item',
            itemId: 'item-2',
            catalogId: 'rug',
            transform: { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] },
            finish: { color: '#b5838d', materialId: 'fabric' }
        });
        left.commit({ kind: 'remove_item', itemId: 'item-2' });
        left.commit({
            kind: 'set_room',
            ...DEFAULT_ROOM,
            width: 6
        });

        const envelope = await buildSnapshotEnvelope(left);
        expect(envelope.appType).toBe(INTERIOR_APP_TYPE);
        expect(envelope.state.baseSeq).toBe(envelope.baseSeq);
        expect(envelope.checksum).toBe(await checksumOfState(envelope.state));
        expect(envelope.checksum).toMatch(/^[0-9a-f]{64}$/);

        const restored = new ReplicaSession('site-c');
        restored.restoreSnapshot(envelope.state, envelope.versionVector);
        expect(restored.highestSeq).toBe(envelope.baseSeq);
        expect(itemById(restored.state, 'item-1')?.finish.color).toBe('#203040');
        expect(itemById(restored.state, 'item-2')).toBeNull();
        expect(restored.state.get('item-2')?.deleted).toBe(true);
        expect(roomOf(restored.state).width).toBe(6);
        expect(fingerprint(restored)).toBe(fingerprint(left));

        // The restored replica has the snapshot vector, so catch-up only asks for new ops.
        left.commit({
            kind: 'set_transform',
            itemId: 'item-1',
            transform: { position: [0.5, 0, -0.5], rotation: [0, 0, 0], scale: [1, 1, 1] }
        });
        const [l, r] = pair();
        connect(left, restored, l, r);

        // The restored log only seeded the snapshot vector, so catch-up brought exactly the new op.
        expect(restored.log.all().length).toBe(1);
        expect(left.log.all().length).toBe(7);
        expect(fingerprint(restored)).toBe(fingerprint(left));
        expect(itemById(restored.state, 'item-1')?.transform.position).toEqual([0.5, 0, -0.5]);
        expect(itemsOf(restored.state)).toHaveLength(1);
    });

    it('comandos emitem operações normais e o undo compensatório converge', () => {
        const left = new ReplicaSession('site-a');
        const right = new ReplicaSession('site-b');
        const [l, r] = pair();
        connect(left, right, l, r);

        const commands = new CommandManager();
        commands.execute(new AddItemCommand(left, 'item-1', 'chair', TRANSFORM, { color: '#6b705c', materialId: 'fabric' }));
        settle(l, r);

        const moved = { ...TRANSFORM, position: [1, 0, 1] as [number, number, number] };
        commands.execute(new TransformCommand(left, 'item-1', TRANSFORM, moved));
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.transform.position).toEqual([1, 0, 1]);

        commands.undo();
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.transform.position).toEqual([0, 0, 0]);

        commands.redo();
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.transform.position).toEqual([1, 0, 1]);

        commands.execute(new FinishCommand(left, 'item-1', { color: '#6b705c', materialId: 'fabric' }, { color: '#abcdef', materialId: 'glass' }));
        commands.execute(new RoomCommand(left, DEFAULT_ROOM, { ...DEFAULT_ROOM, depth: 6 }));
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.finish).toEqual({ color: '#abcdef', materialId: 'glass' });
        expect(roomOf(right.state).depth).toBe(6);

        commands.execute(new DeleteItemCommand(left, 'item-1'));
        settle(l, r);
        expect(itemById(right.state, 'item-1')).toBeNull();

        commands.undo();
        settle(l, r);
        expect(itemById(right.state, 'item-1')?.catalogId).toBe('chair');
        expect(itemById(right.state, 'item-1')?.finish).toEqual({ color: '#abcdef', materialId: 'glass' });
        expect(fingerprint(left)).toBe(fingerprint(right));
    });

    it('presença compartilha a seleção e é limpa ao fechar', () => {
        const [l, r] = pair();
        const left = new PresenceService('alice~1234', l);
        const right = new PresenceService('bob~5678', r);

        left.select('item-1');
        right.select('item-9');
        settle(l, r);

        expect(right.peers()).toEqual([{ siteId: 'alice~1234', nickname: 'alice', selectedItemId: 'item-1' }]);
        expect(left.peers()).toEqual([{ siteId: 'bob~5678', nickname: 'bob', selectedItemId: 'item-9' }]);

        left.release();
        settle(l, r);
        expect(right.peers()[0]?.selectedItemId).toBeNull();

        left.select('item-2');
        settle(l, r);
        left.stop();
        settle(l, r);
        expect(right.peers()[0]?.selectedItemId).toBeNull();

        // Closing the transport clears every remote entry (no stale selection left behind).
        r.close();
        expect(right.peers()).toEqual([]);
        right.stop();
    });
});
