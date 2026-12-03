import { BaseOperation } from '@collab3d/core';
import { Side } from './types';

/** The two operations a chess match has. Both are plain JSON: they travel on the wire. */

export interface MoveOperation extends BaseOperation
{
    kind: 'move';
    /** Coordinates, not indices: the log stays readable. */
    from: string;
    to: string;
    /** Only the piece you promote to; the server always promotes to a queen today. */
    promotion?: 'q' | 'r' | 'b' | 'n';
}

export interface ResignOperation extends BaseOperation
{
    kind: 'resign';
    /** Named because the reducer folds the log without knowing who sent it. */
    side: Side;
}

export type Operation = MoveOperation | ResignOperation;

export type NewOperation =
    | { kind: 'move'; from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' }
    | { kind: 'resign'; side: Side };

const SQUARE = /^[a-h][1-8]$/;
const PROMOTIONS = ['q', 'r', 'b', 'n'];

function isBase(value: unknown): value is BaseOperation
{
    const op = value as BaseOperation;
    return !!op
        && typeof op === 'object'
        && typeof op.kind === 'string'
        && typeof op.id?.siteId === 'string'
        && Number.isInteger(op.id?.lamport)
        && Array.isArray(op.deps);
}

/**
 * The app's wire rule for its own kinds, injected into the framework's `SyncPolicy`. The
 * server runs the same checks (`MoveKindValidator` / `ResignKindValidator`) and then the
 * admission policy decides legality; this one only rejects shapes.
 */
export function isOperation(value: unknown): value is Operation
{
    if (!isBase(value))
        return false;

    const op = value as Operation;
    if (op.kind === 'move')
    {
        const promotion = (op as MoveOperation).promotion;
        return SQUARE.test(op.from)
            && SQUARE.test(op.to)
            && (promotion === undefined || PROMOTIONS.includes(promotion));
    }

    if (op.kind === 'resign')
        return (op as ResignOperation).side === 'w' || (op as ResignOperation).side === 'b';

    return false;
}
