import { GLOBAL_BUS, Session, createCollabApp, CollabApp, CollabAppContext } from '@collab3d/core';
import { CatalogItem, DEFAULT_MATERIAL_ID, catalogItem } from '../catalog/catalog';
import { AddItemCommand } from '../command/AddItemCommand';
import { CommandManager } from '../command/CommandManager';
import { DeleteItemCommand } from '../command/DeleteItemCommand';
import { FinishCommand } from '../command/FinishCommand';
import { cloneFinish, cloneTransform, newItemId } from '../command/ids';
import { RoomCommand } from '../command/RoomCommand';
import { TransformCommand } from '../command/TransformCommand';
import { PeerPresence, PresenceService } from '../collab/PresenceService';
import { ReplicaSession } from '../collab/ReplicaSession';
import { SceneProjector } from '../collab/SceneProjector';
import { itemById, itemsOf, roomOf } from '../collab/interiorState';
import { Finish, RoomState, Transform, Vec3 } from '../collab/Operation';
import { isOperation } from '../collab/validate';
import {
    MAX_HEIGHT,
    MAX_ROOM,
    MAX_SCALE,
    MIN_HEIGHT,
    MIN_ROOM,
    MIN_SCALE,
    isColor,
    isMaterialId
} from '../kinds/validation';

const ERROR_MESSAGES: Record<string, string> = {
    OP_REJECTED: 'O servidor recusou a operação.',
    INVALID_OP: 'Operação inválida.',
    ITEM_NOT_FOUND: 'O móvel não existe mais na sala.',
    ITEM_REMOVED: 'O móvel foi removido por outro participante.',
    STATE_UNAVAILABLE: 'A sala ainda não tem estado no servidor.',
    SNAPSHOT_REJECTED: 'O snapshot foi recusado pelo servidor.',
    SNAPSHOT_TOO_LARGE: 'O snapshot é grande demais.',
    RATE_LIMITED: 'Muitas mensagens; aguarde um instante.',
    UNKNOWN_TYPE: 'Mensagem desconhecida no servidor.'
};

const REJECTION_CODES = new Set([
    'OP_REJECTED',
    'INVALID_OP',
    'ITEM_NOT_FOUND',
    'ITEM_REMOVED',
    'STATE_UNAVAILABLE'
]);

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
    return Math.round(value * 1000) / 1000;
}

function wrapAngle(angle: number): number {
    let next = angle;
    while (next > Math.PI) {
        next -= Math.PI * 2;
    }
    while (next < -Math.PI) {
        next += Math.PI * 2;
    }
    return round(next);
}

/** The application-facing surface of the mounted interior editor. */
export interface InteriorController {
    select(itemId: string | null): void;
    selectedItemId(): string | null;
    pickAt(ndc: { x: number; y: number }): void;
    peers(): PeerPresence[];
    onChange(callback: () => void): () => void;

    addItem(catalogId: string): string | null;
    moveItem(itemId: string, position: Vec3): void;
    rotateItem(itemId: string, deltaRadians: number): void;
    scaleItem(itemId: string, factor: number): void;
    setFinish(itemId: string, finish: Finish): void;
    removeItem(itemId: string): void;
    setRoom(room: RoomState): void;
    undo(): void;
    redo(): void;
    canUndo(): boolean;
    canRedo(): boolean;

    dispose?(): void;
}

export interface InteriorAppHooks {
    onReady?(controller: InteriorController): void;
}

/**
 * Composition root of the interior-design editor: framework lifecycle (scene, camera,
 * sync, loop) comes from createCollabApp; this function only mounts the domain pieces
 * (projector, presence, commands, selection) and returns them to the React shell.
 */
export function createInteriorApp(
    container: HTMLElement,
    replica: ReplicaSession,
    session: Session | null = null,
    hooks: InteriorAppHooks = {}
): CollabApp {
    return createCollabApp({
        container,
        replica,
        session,
        // The app owns the wire rule for its own kinds; snapshots are sent by the app
        // with appType + canonical checksum, so the core's own timer stays off.
        syncPolicy: { validateOperation: isOperation, snapshotIntervalMs: 0 },
        messages: [
            {
                type: 'sync_ack',
                validate: (payload: any) =>
                    typeof payload?.siteId === 'string'
                    && Number.isInteger(payload?.lamport)
                    && Number.isInteger(payload?.seq),
                handle: (payload: { siteId: string; lamport: number; seq: number }) => {
                    replica.confirm(payload.siteId, payload.lamport);
                    replica.noteSeq(payload.seq);
                }
            },
            {
                type: 'error',
                validate: (payload: any) => typeof payload?.code === 'string',
                handle: (payload: { code: string }, context) => {
                    GLOBAL_BUS.emit('ui:toast', ERROR_MESSAGES[payload.code] ?? `O servidor respondeu ${payload.code}.`);
                    if (REJECTION_CODES.has(payload.code)) {
                        replica.rollbackUnconfirmed();
                        context.send({ type: 'sync_hello', vv: replica.log.versionVector() });
                    }
                }
            }
        ],
        mount: (context) => mountInterior(context, replica, session, hooks)
    });
}

function mountInterior(
    context: CollabAppContext,
    replica: ReplicaSession,
    session: Session | null,
    hooks: InteriorAppHooks
): { dispose(): void } {
    const { host } = context;
    const { sceneManager, cameraManager } = host;

    cameraManager.camera.position.set(6.5, 6.2, 7.5);
    cameraManager.camera.lookAt(0, 0.7, 0);

    const projector = new SceneProjector(replica, sceneManager);
    const presence = session ? new PresenceService(replica.clock.id, session.transport) : null;
    const commandManager = new CommandManager();
    const listeners = new Set<() => void>();

    let selectedItemId: string | null = null;

    const notify = (): void => {
        for (const listener of [...listeners]) {
            listener();
        }
    };

    const refreshHighlights = (): void => {
        projector.setSelection(selectedItemId, presence ? presence.peers() : []);
    };

    const unsubscribePresence = presence
        ? presence.onChange(() => {
            refreshHighlights();
            notify();
        })
        : null;

    const unsubscribeReplica = replica.onChange(() => {
        if (selectedItemId !== null && itemById(replica.state, selectedItemId) === null) {
            selectedItemId = null;
            presence?.select(null);
        }
        refreshHighlights();
        notify();
    });

    const select = (itemId: string | null): void => {
        const next = itemId !== null && itemById(replica.state, itemId) !== null ? itemId : null;
        if (next === selectedItemId) {
            return;
        }
        selectedItemId = next;
        presence?.select(next);
        refreshHighlights();
        notify();
    };

    const clampToRoom = (position: Vec3, room: RoomState): Vec3 => [
        round(clamp(position[0], -room.width / 2, room.width / 2)),
        round(clamp(position[1], 0, room.height)),
        round(clamp(position[2], -room.depth / 2, room.depth / 2))
    ];

    const sameNumbers = (left: readonly number[], right: readonly number[]): boolean =>
        left.every((value, index) => Math.abs(value - right[index]) < 1e-6);

    const controller: InteriorController = {
        select,

        selectedItemId: () => selectedItemId,

        pickAt(ndc): void {
            select(projector.pick(ndc, cameraManager.camera));
        },

        peers: () => (presence ? presence.peers() : []),

        onChange(callback): () => void {
            listeners.add(callback);
            return () => listeners.delete(callback);
        },

        addItem(catalogId): string | null {
            const catalog = catalogItem(catalogId);
            if (!catalog) {
                return null;
            }
            const room = roomOf(replica.state);
            const count = itemsOf(replica.state).length;
            const offsetX = ((count % 3) - 1) * Math.min(1.4, room.width / 4);
            const offsetZ = (Math.floor(count / 3) % 3 - 1) * Math.min(1.2, room.depth / 4);
            const position = clampToRoom([offsetX, 0, offsetZ], room);
            const itemId = newItemId();
            const transform: Transform = {
                position,
                rotation: [0, 0, 0],
                scale: [1, 1, 1]
            };
            const finish: Finish = {
                color: catalog.defaultColor,
                materialId: DEFAULT_MATERIAL_ID
            };
            commandManager.execute(new AddItemCommand(replica, itemId, catalogId, transform, finish));
            select(itemId);
            return itemId;
        },

        moveItem(itemId, position): void {
            const item = itemById(replica.state, itemId);
            if (!item) {
                return;
            }
            const room = roomOf(replica.state);
            const next = clampToRoom(position, room);
            if (sameNumbers(item.transform.position, next)) {
                return;
            }
            const after: Transform = { ...cloneTransform(item.transform), position: next };
            commandManager.execute(new TransformCommand(replica, itemId, item.transform, after));
        },

        rotateItem(itemId, deltaRadians): void {
            const item = itemById(replica.state, itemId);
            if (!item) {
                return;
            }
            const nextRotation: Vec3 = [
                item.transform.rotation[0],
                wrapAngle(item.transform.rotation[1] + deltaRadians),
                item.transform.rotation[2]
            ];
            if (sameNumbers(item.transform.rotation, nextRotation)) {
                return;
            }
            const after: Transform = { ...cloneTransform(item.transform), rotation: nextRotation };
            commandManager.execute(new TransformCommand(replica, itemId, item.transform, after));
        },

        scaleItem(itemId, factor): void {
            const item = itemById(replica.state, itemId);
            if (!item) {
                return;
            }
            const nextScale: Vec3 = [
                round(clamp(item.transform.scale[0] * factor, MIN_SCALE, MAX_SCALE)),
                round(clamp(item.transform.scale[1] * factor, MIN_SCALE, MAX_SCALE)),
                round(clamp(item.transform.scale[2] * factor, MIN_SCALE, MAX_SCALE))
            ];
            if (sameNumbers(item.transform.scale, nextScale)) {
                return;
            }
            const after: Transform = { ...cloneTransform(item.transform), scale: nextScale };
            commandManager.execute(new TransformCommand(replica, itemId, item.transform, after));
        },

        setFinish(itemId, finish): void {
            const item = itemById(replica.state, itemId);
            if (!item) {
                return;
            }
            if (!isColor(finish.color) || !isMaterialId(finish.materialId)) {
                return;
            }
            if (item.finish.color === finish.color && item.finish.materialId === finish.materialId) {
                return;
            }
            commandManager.execute(new FinishCommand(replica, itemId, item.finish, cloneFinish(finish)));
        },

        removeItem(itemId): void {
            if (!itemById(replica.state, itemId)) {
                return;
            }
            commandManager.execute(new DeleteItemCommand(replica, itemId));
            if (selectedItemId === itemId) {
                select(null);
            }
        },

        setRoom(room): void {
            const before = roomOf(replica.state);
            const after: RoomState = {
                width: round(clamp(room.width, MIN_ROOM, MAX_ROOM)),
                depth: round(clamp(room.depth, MIN_ROOM, MAX_ROOM)),
                height: round(clamp(room.height, MIN_HEIGHT, MAX_HEIGHT)),
                wallColor: isColor(room.wallColor) ? room.wallColor : before.wallColor,
                floorColor: isColor(room.floorColor) ? room.floorColor : before.floorColor,
                floorMaterialId: isMaterialId(room.floorMaterialId) ? room.floorMaterialId : before.floorMaterialId
            };
            if (after.width === before.width && after.depth === before.depth && after.height === before.height
                && after.wallColor === before.wallColor && after.floorColor === before.floorColor
                && after.floorMaterialId === before.floorMaterialId) {
                return;
            }
            commandManager.execute(new RoomCommand(replica, before, after));
        },

        undo(): void {
            commandManager.undo();
            refreshHighlights();
            notify();
        },

        redo(): void {
            commandManager.redo();
            refreshHighlights();
            notify();
        },

        canUndo: () => commandManager.canUndo,

        canRedo: () => commandManager.canRedo,

        dispose(): void {
            presence?.stop();
            projector.dispose();
        }
    };

    refreshHighlights();
    context.onFrame(() => {
        projector.updateHighlights();
    });
    hooks.onReady?.(controller);

    return {
        dispose: () => {
            unsubscribeReplica();
            unsubscribePresence?.();
            presence?.stop();
            projector.dispose();
            listeners.clear();
        }
    };
}

export type { CatalogItem };
