import { Command } from './Command';

/** Undo/redo history of the interior editor. Commands stay opaque to the manager. */
export class CommandManager {
    private undoStack: Command[] = [];
    private redoStack: Command[] = [];

    public execute(command: Command): void {
        if (!command) {
            return;
        }
        command.execute();
        this.undoStack.push(command);
        this.redoStack = [];
    }

    public undo(): void {
        const command = this.undoStack.pop();
        if (!command) {
            return;
        }
        command.undo();
        this.redoStack.push(command);
    }

    public redo(): void {
        const command = this.redoStack.pop();
        if (!command) {
            return;
        }
        command.execute();
        this.undoStack.push(command);
    }

    public get canUndo(): boolean {
        return this.undoStack.length > 0;
    }

    public get canRedo(): boolean {
        return this.redoStack.length > 0;
    }
}
