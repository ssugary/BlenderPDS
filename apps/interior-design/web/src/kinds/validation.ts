import { hasCatalogItem, hasMaterial } from '../catalog/catalog';
import { Finish, Transform, Vec3 } from '../collab/Operation';

/**
 * Wire validation for the interior-design operation kinds.
 *
 * These predicates are the single client definition of "a well-formed interior
 * operation". The server validators mirror them (same id format, same catalog ids, same
 * ranges), and the shared contracts files in contracts/interior-design prove they agree.
 */

export const ROOM_RECORD_ID = 'room';

export const MIN_ROOM = 2;
export const MAX_ROOM = 20;
export const MIN_HEIGHT = 2;
export const MAX_HEIGHT = 5;
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 10;
export const MAX_POSITION = 20;
export const MAX_ROTATION = Math.PI * 2;

const SAFE_ID = /^[a-z0-9_-]{1,100}$/;
const COLOR = /^#[0-9a-f]{6}$/;

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isOperationBase(value: unknown): value is Record<string, unknown> {
    if (!isRecord(value)) {
        return false;
    }

    const id = value.id;
    return isRecord(id)
        && typeof id.lamport === 'number'
        && Number.isInteger(id.lamport)
        && id.lamport >= 0
        && typeof id.siteId === 'string'
        && id.siteId.length > 0
        && typeof value.author === 'string'
        && Array.isArray(value.deps)
        && value.deps.length === 0;
}

export function isSafeId(value: unknown): value is string {
    return typeof value === 'string' && SAFE_ID.test(value);
}

export function isItemId(value: unknown): value is string {
    return isSafeId(value) && value !== ROOM_RECORD_ID;
}

export function isCatalogId(value: unknown): value is string {
    return isSafeId(value) && hasCatalogItem(value);
}

export function isMaterialId(value: unknown): value is string {
    return isSafeId(value) && hasMaterial(value);
}

export function isColor(value: unknown): value is string {
    return typeof value === 'string' && COLOR.test(value);
}

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isVec3(value: unknown): value is Vec3 {
    return Array.isArray(value) && value.length === 3 && value.every(isFiniteNumber);
}

export function isPosition(value: unknown): value is Vec3 {
    if (!isVec3(value)) {
        return false;
    }
    const [x, y, z] = value;
    return x >= -MAX_POSITION && x <= MAX_POSITION
        && y >= 0 && y <= MAX_HEIGHT
        && z >= -MAX_POSITION && z <= MAX_POSITION;
}

export function isRotation(value: unknown): value is Vec3 {
    return isVec3(value) && value.every((component) => component >= -MAX_ROTATION && component <= MAX_ROTATION);
}

export function isScale(value: unknown): value is Vec3 {
    return isVec3(value) && value.every((component) => component >= MIN_SCALE && component <= MAX_SCALE);
}

export function isTransform(value: unknown): value is Transform {
    return isRecord(value)
        && isPosition(value.position)
        && isRotation(value.rotation)
        && isScale(value.scale);
}

export function isFinish(value: unknown): value is Finish {
    return isRecord(value)
        && isColor(value.color)
        && isMaterialId(value.materialId);
}

export function isRoomDimension(value: unknown, min: number, max: number): value is number {
    return isFiniteNumber(value) && value >= min && value <= max;
}
