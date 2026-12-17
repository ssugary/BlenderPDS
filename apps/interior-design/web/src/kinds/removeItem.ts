import { OperationKindDefinition } from '@collab3d/core';
import { RemoveItem } from '../collab/Operation';
import { Change } from './types';
import { isItemId, isOperationBase } from './validation';

/** Tombstone: the record stays in the document so a newer add can revive it. */
export const removeItemKind: OperationKindDefinition<RemoveItem, Change> = {
    kind: 'remove_item',

    validate(op: unknown): op is RemoveItem {
        return isOperationBase(op)
            && op.kind === 'remove_item'
            && isItemId(op.itemId);
    },

    apply(draft, op) {
        const record = draft.get(op.itemId);
        if (!record) {
            return [];
        }

        const wasDeleted = !draft.isPresent(record);
        draft.removeFromSet(record, op.id);
        const nowDeleted = !draft.isPresent(record);

        return !wasDeleted && nowDeleted
            ? [{ type: 'removed', itemId: op.itemId }]
            : [];
    }
};
