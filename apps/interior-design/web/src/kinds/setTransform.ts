import { OperationKindDefinition } from '@collab3d/core';
import { SetTransform } from '../collab/Operation';
import { Change } from './types';
import { isItemId, isOperationBase, isTransform } from './validation';

/** Moves, rotates and scales an item: position, rotation and scale are LWW per field. */
export const setTransformKind: OperationKindDefinition<SetTransform, Change> = {
    kind: 'set_transform',

    validate(op: unknown): op is SetTransform {
        return isOperationBase(op)
            && op.kind === 'set_transform'
            && isItemId(op.itemId)
            && isTransform(op.transform);
    },

    apply(draft, op) {
        const record = draft.get(op.itemId);
        if (!record) {
            return [];
        }

        let changed = false;
        changed = draft.writeField(record, 'position', [...op.transform.position], op.id) || changed;
        changed = draft.writeField(record, 'rotation', [...op.transform.rotation], op.id) || changed;
        changed = draft.writeField(record, 'scale', [...op.transform.scale], op.id) || changed;

        return changed && draft.isPresent(record)
            ? [{ type: 'changed', itemId: op.itemId }]
            : [];
    }
};
