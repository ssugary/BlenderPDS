import { DocumentState as CoreDocumentState } from '@collab3d/core';
import { Change, interiorKinds } from '../kinds';
import { Operation } from './Operation';

export type { Change } from '../kinds';

/** The app's view of the generic CRDT: its own operation union and change union. */
export type InteriorDocumentState = CoreDocumentState<Change>;

export function createInteriorDocumentState(): InteriorDocumentState {
    return new CoreDocumentState(interiorKinds());
}

/** Rebuild a state from a log prefix (used when unconfirmed operations are rolled back). */
export function replayInteriorDocumentState(ops: readonly Operation[]): InteriorDocumentState {
    return CoreDocumentState.replay<Change>(ops, interiorKinds());
}
