import { VersionVector } from '@collab3d/core';
import { interiorKinds } from '../kinds';
import { isOperationBase } from '../kinds/validation';
import { Operation } from './Operation';

const MAX_VERSION_ENTRIES = 100;
const kinds = interiorKinds();

/**
 * Wire rule injected into the framework's SyncPolicy: an unknown kind or a malformed
 * payload never reaches the document. No switch over kinds here — the registry decides.
 */
export function isOperation(value: unknown): value is Operation {
    if (!isOperationBase(value)) {
        return false;
    }
    const kind = value.kind;
    if (typeof kind !== 'string') {
        return false;
    }
    const definition = kinds.get(kind);
    return definition !== undefined && definition.validate(value);
}

export function isVersionVector(value: unknown): value is VersionVector {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return false;
    }
    const entries = Object.entries(value);
    return entries.length <= MAX_VERSION_ENTRIES
        && entries.every(([site, lamport]) =>
            typeof site === 'string' && site.length > 0 && site.length <= 100
            && typeof lamport === 'number' && Number.isInteger(lamport) && lamport >= 0);
}
