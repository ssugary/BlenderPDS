import { BaseOperation } from '@collab3d/core';

/**
 * Operations carry results, not recipes: "set this transform", never "move by +1".
 * Everything is plain JSON so the same shape travels on the wire and is stored in the log.
 */

export type Vec3 = [number, number, number];

export interface Transform {
    position: Vec3;
    rotation: Vec3;
    scale: Vec3;
}

export interface Finish {
    color: string;
    materialId: string;
}

export interface RoomState {
    width: number;
    depth: number;
    height: number;
    wallColor: string;
    floorColor: string;
    floorMaterialId: string;
}

export interface AddItem extends BaseOperation {
    kind: 'add_item';
    itemId: string;
    catalogId: string;
    transform: Transform;
    finish: Finish;
}

export interface SetTransform extends BaseOperation {
    kind: 'set_transform';
    itemId: string;
    transform: Transform;
}

export interface SetFinish extends BaseOperation {
    kind: 'set_finish';
    itemId: string;
    color: string;
    materialId: string;
}

export interface RemoveItem extends BaseOperation {
    kind: 'remove_item';
    itemId: string;
}

export interface SetRoom extends BaseOperation {
    kind: 'set_room';
    width: number;
    depth: number;
    height: number;
    wallColor: string;
    floorColor: string;
    floorMaterialId: string;
}

export type Operation = AddItem | SetTransform | SetFinish | RemoveItem | SetRoom;

/** Distributes Omit over the union so callers build an op without id/author/deps. */
export type NewOperation =
    Operation extends infer O ? (O extends Operation ? Omit<O, 'id' | 'author' | 'deps'> : never) : never;
