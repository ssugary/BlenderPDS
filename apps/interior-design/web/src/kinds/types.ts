/** What applying an operation reports back, so the projectors only redraw when needed. */
export type Change =
    | { type: 'added'; itemId: string }
    | { type: 'removed'; itemId: string }
    | { type: 'changed'; itemId: string }
    | { type: 'room' }
    | { type: 'reset' };
