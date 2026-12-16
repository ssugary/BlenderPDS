import { Command } from './Command';
import { cloneFinish } from './ids';
import { ReplicaSession } from '../collab/ReplicaSession';
import { Finish } from '../collab/Operation';

/** Changes color and material in one set_finish; undo commits the previous finish. */
export class FinishCommand extends Command {
    private readonly before: Finish;
    private readonly after: Finish;

    public constructor(
        private readonly session: ReplicaSession,
        private readonly itemId: string,
        before: Finish,
        after: Finish
    ) {
        super();
        this.before = cloneFinish(before);
        this.after = cloneFinish(after);
    }

    public execute(): void {
        this.session.commit({
            kind: 'set_finish',
            itemId: this.itemId,
            color: this.after.color,
            materialId: this.after.materialId
        });
    }

    public undo(): void {
        this.session.commit({
            kind: 'set_finish',
            itemId: this.itemId,
            color: this.before.color,
            materialId: this.before.materialId
        });
    }

    public redo(): void {
        this.execute();
    }
}
