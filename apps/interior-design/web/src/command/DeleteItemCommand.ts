import { Command } from './Command';
import { ReplicaSession } from '../collab/ReplicaSession';
import { catalogIdOf, finishOf, transformOf } from '../collab/interiorState';

/** Removes an item; undo re-adds the same id using the values still in the record. */
export class DeleteItemCommand extends Command {
    public constructor(
        private readonly session: ReplicaSession,
        private readonly itemId: string
    ) {
        super();
    }

    public execute(): void {
        this.session.commit({ kind: 'remove_item', itemId: this.itemId });
    }

    public undo(): void {
        const record = this.session.state.get(this.itemId);
        if (!record) {
            return;
        }
        const catalogId = catalogIdOf(record);
        if (catalogId.length === 0) {
            return;
        }
        this.session.commit({
            kind: 'add_item',
            itemId: this.itemId,
            catalogId,
            transform: transformOf(record),
            finish: finishOf(record)
        });
    }

    public redo(): void {
        this.execute();
    }
}
