import { OperationKindDefinition } from '@collab3d/core';
import { AddItem } from '../collab/Operation';
import { Change } from './types';
import { isCatalogId, isFinish, isItemId, isOperationBase, isTransform } from './validation';

/**
 * Creates an item and revives it when the add is newer than the remove. The catalog id
 * lives in the record's immutable meta; fields are separate LWW registers.
 */
export const addItemKind: OperationKindDefinition<AddItem, Change> = {
    kind: 'add_item',

    validate(op: unknown): op is AddItem {
        return isOperationBase(op)
            && op.kind === 'add_item'
            && isItemId(op.itemId)
            && isCatalogId(op.catalogId)
            && isTransform(op.transform)
            && isFinish(op.finish);
    },

    apply(draft, op) {
        const existing = draft.get(op.itemId);

        if (!existing) {
            const record = draft.create(op.itemId, op.id, { catalogId: op.catalogId });
            draft.writeField(record, 'position', [...op.transform.position], op.id);
            draft.writeField(record, 'rotation', [...op.transform.rotation], op.id);
            draft.writeField(record, 'scale', [...op.transform.scale], op.id);
            draft.writeField(record, 'color', op.finish.color, op.id);
            draft.writeField(record, 'materialId', op.finish.materialId, op.id);
            draft.addToSet(record, op.id);
            return [{ type: 'added', itemId: op.itemId }];
        }

        const wasDeleted = !draft.isPresent(existing);
        let changed = false;
        changed = draft.writeField(existing, 'position', [...op.transform.position], op.id) || changed;
        changed = draft.writeField(existing, 'rotation', [...op.transform.rotation], op.id) || changed;
        changed = draft.writeField(existing, 'scale', [...op.transform.scale], op.id) || changed;
        changed = draft.writeField(existing, 'color', op.finish.color, op.id) || changed;
        changed = draft.writeField(existing, 'materialId', op.finish.materialId, op.id) || changed;
        draft.addToSet(existing, op.id);

        const nowDeleted = !draft.isPresent(existing);
        if (wasDeleted && !nowDeleted) {
            return [{ type: 'added', itemId: op.itemId }];
        }
        if (!nowDeleted && changed) {
            return [{ type: 'changed', itemId: op.itemId }];
        }
        return [];
    }
};
