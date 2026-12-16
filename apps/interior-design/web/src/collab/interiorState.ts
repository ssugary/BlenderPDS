import { DocumentRecord, LwwStrategy } from '@collab3d/core';
import { DEFAULT_MATERIAL_ID } from '../catalog/catalog';
import { Finish, RoomState, Transform, Vec3 } from './Operation';

/**
 * The app's facade over the generic DocumentState: named field accessors for the
 * interior domain. DocumentState itself stays domain-free; everything that knows what a
 * "room" or an "item" means lives here.
 */

export const ROOM_RECORD_ID = 'room';

export const DEFAULT_ROOM: RoomState = {
    width: 5,
    depth: 4,
    height: 2.7,
    wallColor: '#f1eee8',
    floorColor: '#d9c3a5',
    floorMaterialId: 'light_wood'
};

export const DEFAULT_TRANSFORM: Transform = {
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1]
};

export const DEFAULT_FINISH: Finish = {
    color: '#ffffff',
    materialId: DEFAULT_MATERIAL_ID
};

export interface InteriorItem {
    id: string;
    catalogId: string;
    transform: Transform;
    finish: Finish;
}

/** The slice of the document the accessors need (a full DocumentState or a snapshot). */
export interface DocumentSource {
    get(objectId: string): DocumentRecord | undefined;
    all(): IterableIterator<DocumentRecord>;
}

function numberField(record: DocumentRecord, name: string, fallback: number): number {
    const value = LwwStrategy.value<number>(record, name);
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringField(record: DocumentRecord, name: string, fallback: string): string {
    const value = LwwStrategy.value<string>(record, name);
    return typeof value === 'string' && value.length > 0 ? value : fallback;
}

function vectorField(record: DocumentRecord, name: string, fallback: Vec3): Vec3 {
    const value = LwwStrategy.value<number[]>(record, name);
    if (Array.isArray(value) && value.length === 3 && value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
        return [value[0], value[1], value[2]];
    }
    return [fallback[0], fallback[1], fallback[2]];
}

export function catalogIdOf(record: DocumentRecord): string {
    const value = record.meta.get('catalogId');
    return typeof value === 'string' ? value : '';
}

export function transformOf(record: DocumentRecord): Transform {
    return {
        position: vectorField(record, 'position', DEFAULT_TRANSFORM.position),
        rotation: vectorField(record, 'rotation', DEFAULT_TRANSFORM.rotation),
        scale: vectorField(record, 'scale', DEFAULT_TRANSFORM.scale)
    };
}

export function finishOf(record: DocumentRecord): Finish {
    return {
        color: stringField(record, 'color', DEFAULT_FINISH.color),
        materialId: stringField(record, 'materialId', DEFAULT_FINISH.materialId)
    };
}

export function roomOf(source: DocumentSource): RoomState {
    const record = source.get(ROOM_RECORD_ID);
    if (!record) {
        return { ...DEFAULT_ROOM };
    }
    return {
        width: numberField(record, 'width', DEFAULT_ROOM.width),
        depth: numberField(record, 'depth', DEFAULT_ROOM.depth),
        height: numberField(record, 'height', DEFAULT_ROOM.height),
        wallColor: stringField(record, 'wallColor', DEFAULT_ROOM.wallColor),
        floorColor: stringField(record, 'floorColor', DEFAULT_ROOM.floorColor),
        floorMaterialId: stringField(record, 'floorMaterialId', DEFAULT_ROOM.floorMaterialId)
    };
}

export function itemOf(record: DocumentRecord): InteriorItem | null {
    if (record.id === ROOM_RECORD_ID || record.deleted) {
        return null;
    }
    const catalogId = catalogIdOf(record);
    if (catalogId.length === 0) {
        return null;
    }
    return {
        id: record.id,
        catalogId,
        transform: transformOf(record),
        finish: finishOf(record)
    };
}

export function itemById(source: DocumentSource, itemId: string | null): InteriorItem | null {
    if (!itemId || itemId === ROOM_RECORD_ID) {
        return null;
    }
    const record = source.get(itemId);
    return record ? itemOf(record) : null;
}

/** Every live item, in a stable order so both projectors and snapshots agree. */
export function itemsOf(source: DocumentSource): InteriorItem[] {
    const items: InteriorItem[] = [];
    for (const record of source.all()) {
        const item = itemOf(record);
        if (item) {
            items.push(item);
        }
    }
    return items.sort((left, right) => left.id.localeCompare(right.id));
}
