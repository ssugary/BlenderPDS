import { BaseOperation } from '@collab3d/core';
import { applyMove, initialGame, isLegal, resigned, square } from './rules';
import { GameState, Side } from './types';

/** One played ply, in the order the log has it. */
export interface Ply
{
    ply: number;
    side: Side;
    from: number;
    to: number;
}

export interface Replay
{
    game: GameState;
    plies: Ply[];
}

/**
 * The board is a fold over the ordered log, not a value stored in the document.
 *
 * That is the design point of this instance: a position is the result of the moves that
 * entered it, in the server's `seq` order, so two replicas holding the same log build the
 * same board. Storing the position itself in a last-writer-wins field would let one
 * player's move silently erase the other's.
 *
 * Local (optimistic) operations join the same array, so the board reacts immediately; a
 * refusal drops them again (see `ReplicaSession.rollbackUnconfirmed`).
 */
export function replay(operations: readonly BaseOperation[]): Replay
{
    let game = initialGame();
    const plies: Ply[] = [];

    for (const operation of operations)
    {
        if (game.result !== null)
            break;

        if (operation.kind === 'move')
        {
            const from = square(String((operation as { from?: unknown }).from ?? ''));
            const to = square(String((operation as { to?: unknown }).to ?? ''));
            if (!isLegal(game, from, to))
                continue;

            const side = game.sideToMove;
            game = applyMove(game, from, to);
            plies.push({ ply: plies.length + 1, side, from, to });
            continue;
        }

        if (operation.kind === 'resign')
        {
            const side = (operation as { side?: unknown }).side;
            if (side === 'w' || side === 'b')
                game = { ...resigned(game, side), lastMove: game.lastMove };
        }
    }

    return { game, plies };
}

/** Legal destinations from a square — what the board highlights. */
export function legalTargets(game: GameState, from: number | null): number[]
{
    if (from === null || game.result !== null)
        return [];

    const piece = game.squares[from] ?? '';
    if (piece === '' || piece[0] !== game.sideToMove)
        return [];

    const out: number[] = [];
    for (let to = 0; to < 64; to++)
    {
        if (isLegal(game, from, to))
            out.push(to);
    }
    return out;
}
