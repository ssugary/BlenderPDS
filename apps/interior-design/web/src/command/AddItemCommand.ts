import { Command } from './Command';
import { cloneFinish, cloneTransform } from './ids';
import { ReplicaSession } from '../collab/ReplicaSession';
import { Finish, Transform } from '../collab/Operation';

/** Adds an item; undo tombstones it, redo revives the same id with a newer add stamp. */
export class AddItemCommand extends Command {
    public constructor(
        private readonly session: ReplicaSession,
        public readonly itemId: string,
        private readonly catalogId: string,
        private readonly transform: Transform,
        private readonly finish: Finish
    ) {
        super();
    }

    public execute(): void {
        this.session.commit({
            kind: 'add_item',
            itemId: this.itemId,
            catalogId: this.catalogId,
            transform: cloneTransform(this.transform),
            finish: cloneFinish(this.finish)
        });
    }

    public undo(): void {
        this.session.commit({ kind: 'remove_item', itemId: this.itemId });
    }

    public redo(): void {
        this.execute();
    }
}
