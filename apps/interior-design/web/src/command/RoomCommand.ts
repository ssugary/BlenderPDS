import { Command } from './Command';
import { ReplicaSession } from '../collab/ReplicaSession';
import { RoomState } from '../collab/Operation';

function copyRoom(room: RoomState): RoomState {
    return {
        width: room.width,
        depth: room.depth,
        height: room.height,
        wallColor: room.wallColor,
        floorColor: room.floorColor,
        floorMaterialId: room.floorMaterialId
    };
}

/** Resizes or refinished the room; undo commits the previous room as a new set_room. */
export class RoomCommand extends Command {
    private readonly before: RoomState;
    private readonly after: RoomState;

    public constructor(
        private readonly session: ReplicaSession,
        before: RoomState,
        after: RoomState
    ) {
        super();
        this.before = copyRoom(before);
        this.after = copyRoom(after);
    }

    public execute(): void {
        this.session.commit({ kind: 'set_room', ...copyRoom(this.after) });
    }

    public undo(): void {
        this.session.commit({ kind: 'set_room', ...copyRoom(this.before) });
    }

    public redo(): void {
        this.execute();
    }
}
