/**
 * One undoable unit for the interior editor. Undo is compensatory: undo() emits a
 * normal operation with the previous value (never a special "undo" kind), so every
 * replica converges on the result like any other edit.
 */
export abstract class Command {
    abstract execute(): void;
    abstract undo(): void;
    abstract redo(): void;
}
