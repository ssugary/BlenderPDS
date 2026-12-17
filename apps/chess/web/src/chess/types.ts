/** Shared vocabulary of the client engine. Mirrors the Java `ChessState`. */

export type Side = 'w' | 'b';

/**
 * A position without the game result: exactly what the rules need. Squares are
 * `a1 = 0 ... h8 = 63`; each entry is `""` or `<side><piece>` (`wP`, `bK`).
 */
export interface Position
{
    squares: string[];
    sideToMove: Side;
    /** Subset of `KQkq`, or `-`. */
    castling: string;
    /** Target square of a double pawn push, or -1. */
    epSquare: number;
    halfmove: number;
    moveNumber: number;
}

export interface Move
{
    from: number;
    to: number;
}

/** A position plus how the game ended and what was played last (for the highlight). */
export interface GameState extends Position
{
    result: string | null;
    resultReason: string | null;
    lastMove: Move | null;
}
