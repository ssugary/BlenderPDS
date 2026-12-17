import { OperationKindRegistry } from '@collab3d/core';
import { addItemKind } from './addItem';
import { removeItemKind } from './removeItem';
import { setFinishKind } from './setFinish';
import { setRoomKind } from './setRoom';
import { setTransformKind } from './setTransform';
import { Change } from './types';

export type { Change } from './types';

/**
 * The interior-design contribution to the framework: its five operation kinds in one
 * table. A fresh registry per document keeps the core's "duplicate kind is a bug" rule
 * honest and lets tests build independent documents.
 */
export function interiorKinds(): OperationKindRegistry<Change> {
    return new OperationKindRegistry<Change>([
        addItemKind,
        setTransformKind,
        setFinishKind,
        removeItemKind,
        setRoomKind
    ]);
}
