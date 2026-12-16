/**
 * A pointer tool of the interior editor. Tools only compute intent (for example, the
 * plan's drag offset and clamped position); commands turn that intent into operations.
 */
export interface Tool {
    readonly name: string;
}
