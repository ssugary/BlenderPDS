import { OperationKindDefinition } from '@collab3d/core';
import { SetRoom } from '../collab/Operation';
import { Change } from './types';
import {
    MAX_HEIGHT,
    MAX_ROOM,
    MIN_HEIGHT,
    MIN_ROOM,
    ROOM_RECORD_ID,
    isColor,
    isMaterialId,
    isOperationBase,
    isRoomDimension
} from './validation';

/**
 * Dimensions and finish of the room itself. It lives in the fixed record `room`
 * (item ids may not use that id), so it survives snapshot and replay like any item.
 */
export const setRoomKind: OperationKindDefinition<SetRoom, Change> = {
    kind: 'set_room',

    validate(op: unknown): op is SetRoom {
        return isOperationBase(op)
            && op.kind === 'set_room'
            && isRoomDimension(op.width, MIN_ROOM, MAX_ROOM)
            && isRoomDimension(op.depth, MIN_ROOM, MAX_ROOM)
            && isRoomDimension(op.height, MIN_HEIGHT, MAX_HEIGHT)
            && isColor(op.wallColor)
            && isColor(op.floorColor)
            && isMaterialId(op.floorMaterialId);
    },

    apply(draft, op) {
        let record = draft.get(ROOM_RECORD_ID);
        if (!record) {
            record = draft.create(ROOM_RECORD_ID, op.id);
        }

        let changed = false;
        changed = draft.writeField(record, 'width', op.width, op.id) || changed;
        changed = draft.writeField(record, 'depth', op.depth, op.id) || changed;
        changed = draft.writeField(record, 'height', op.height, op.id) || changed;
        changed = draft.writeField(record, 'wallColor', op.wallColor, op.id) || changed;
        changed = draft.writeField(record, 'floorColor', op.floorColor, op.id) || changed;
        changed = draft.writeField(record, 'floorMaterialId', op.floorMaterialId, op.id) || changed;

        return changed ? [{ type: 'room' }] : [];
    }
};
