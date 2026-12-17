import { OperationKindDefinition } from '@collab3d/core';
import { SetFinish } from '../collab/Operation';
import { Change } from './types';
import { isColor, isItemId, isMaterialId, isOperationBase } from './validation';

/** Changes the color and material of an item: two LWW registers, each with its own stamp. */
export const setFinishKind: OperationKindDefinition<SetFinish, Change> = {
    kind: 'set_finish',

    validate(op: unknown): op is SetFinish {
        return isOperationBase(op)
            && op.kind === 'set_finish'
            && isItemId(op.itemId)
            && isColor(op.color)
            && isMaterialId(op.materialId);
    },

    apply(draft, op) {
        const record = draft.get(op.itemId);
        if (!record) {
            return [];
        }

        let changed = false;
        changed = draft.writeField(record, 'color', op.color, op.id) || changed;
        changed = draft.writeField(record, 'materialId', op.materialId, op.id) || changed;

        return changed && draft.isPresent(record)
            ? [{ type: 'changed', itemId: op.itemId }]
            : [];
    }
};
