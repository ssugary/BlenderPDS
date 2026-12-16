import { Command } from './Command';
import { cloneTransform } from './ids';
import { ReplicaSession } from '../collab/ReplicaSession';
import { Transform } from '../collab/Operation';

/** One set_transform per gesture; undo commits the previous transform as a new op. */
export class TransformCommand extends Command {
    private readonly before: Transform;
    private readonly after: Transform;

    public constructor(
        private readonly session: ReplicaSession,
        private readonly itemId: string,
        before: Transform,
        after: Transform
    ) {
        super();
        this.before = cloneTransform(before);
        this.after = cloneTransform(after);
    }

    public execute(): void {
        this.session.commit({ kind: 'set_transform', itemId: this.itemId, transform: cloneTransform(this.after) });
    }

    public undo(): void {
        this.session.commit({ kind: 'set_transform', itemId: this.itemId, transform: cloneTransform(this.before) });
    }

    public redo(): void {
        this.execute();
    }
}
