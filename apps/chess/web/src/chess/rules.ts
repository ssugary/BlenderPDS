import { GameState, Move, Position, Side } from './types';

/**
 * The client half of the rules. The server is the authority, so this engine exists for
 * feedback (which moves may I pick?) and for deriving the board from the log — never to
 * decide what is allowed. Deliberate simplifications match the Java side: promotion is
 * always to a queen, and repetition / fifty-move draws are not adjudicated.
 */

const FILES = 'abcdefgh';

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export const SQUARES = 64;

export const file = (square: number): number => square % 8;
export const rank = (square: number): number => Math.floor(square / 8);
const onBoard = (f: number, r: number): boolean => f >= 0 && f < 8 && r >= 0 && r < 8;
const index = (f: number, r: number): number => r * 8 + f;

export const sideOf = (piece: string): Side | '' => (piece === '' ? '' : piece[0] as Side);
export const typeOf = (piece: string): string => piece[1] ?? '';

export function square(coord: string): number
{
    if (!coord || coord.length !== 2)
        return -1;
    const f = FILES.indexOf(coord[0]);
    const r = coord.charCodeAt(1) - 49;
    return onBoard(f, r) ? index(f, r) : -1;
}

export function coordinate(square: number): string
{
    return FILES[file(square)] + (rank(square) + 1);
}

export function initialPosition(): Position
{
    const squares = new Array<string>(SQUARES).fill('');
    const back = 'RNBQKBNR';
    for (let f = 0; f < 8; f++)
    {
        squares[f] = `w${back[f]}`;
        squares[8 + f] = 'wP';
        squares[48 + f] = 'bP';
        squares[56 + f] = `b${back[f]}`;
    }
    return { squares, sideToMove: 'w', castling: 'KQkq', epSquare: -1, halfmove: 0, moveNumber: 1 };
}

export const initialGame = (): GameState => ({ ...initialPosition(), result: null, resultReason: null, lastMove: null });

/** Squares the piece on `from` attacks, ignoring whether the move exposes its own king. */
export function targets(position: Position, from: number): number[]
{
    const piece = position.squares[from] ?? '';
    if (piece === '')
        return [];

    const side = sideOf(piece) as Side;
    const out: number[] = [];
    const f = file(from);
    const r = rank(from);

    switch (typeOf(piece))
    {
        case 'P': pawnTargets(position, side, f, r, out); break;
        case 'N': jumpTargets(position, side, f, r, KNIGHT, out); break;
        case 'K': jumpTargets(position, side, f, r, KING, out); castlingTargets(position, side, f, r, out); break;
        case 'R': slideTargets(position, side, f, r, ROOK_DIRS, out); break;
        case 'B': slideTargets(position, side, f, r, BISHOP_DIRS, out); break;
        case 'Q':
            slideTargets(position, side, f, r, ROOK_DIRS, out);
            slideTargets(position, side, f, r, BISHOP_DIRS, out);
            break;
        default: break;
    }
    return out;
}

function pawnTargets(position: Position, side: Side, f: number, r: number, out: number[]): void
{
    const dir = side === 'w' ? 1 : -1;
    const startRank = side === 'w' ? 1 : 6;

    if (onBoard(f, r + dir) && position.squares[index(f, r + dir)] === '')
    {
        out.push(index(f, r + dir));
        if (r === startRank && position.squares[index(f, r + 2 * dir)] === '')
            out.push(index(f, r + 2 * dir));
    }

    for (const df of [-1, 1])
    {
        const tf = f + df;
        const tr = r + dir;
        if (!onBoard(tf, tr))
            continue;

        const target = index(tf, tr);
        const there = position.squares[target];
        if (there !== '' && sideOf(there) !== side)
            out.push(target);
        else if (there === '' && target === position.epSquare)
            out.push(target);
    }
}

function jumpTargets(position: Position, side: Side, f: number, r: number, offsets: number[][], out: number[]): void
{
    for (const [df, dr] of offsets)
    {
        const tf = f + df;
        const tr = r + dr;
        if (!onBoard(tf, tr))
            continue;

        const there = position.squares[index(tf, tr)];
        if (there === '' || sideOf(there) !== side)
            out.push(index(tf, tr));
    }
}

function slideTargets(position: Position, side: Side, f: number, r: number, directions: number[][], out: number[]): void
{
    for (const [df, dr] of directions)
    {
        let tf = f + df;
        let tr = r + dr;
        while (onBoard(tf, tr))
        {
            const there = position.squares[index(tf, tr)];
            if (there === '')
            {
                out.push(index(tf, tr));
            }
            else
            {
                if (sideOf(there) !== side)
                    out.push(index(tf, tr));
                break;
            }
            tf += df;
            tr += dr;
        }
    }
}

function castlingTargets(position: Position, side: Side, f: number, r: number, out: number[]): void
{
    if (f !== 4)
        return;

    const white = side === 'w';
    const home = white ? 0 : 7;
    if (r !== home)
        return;

    const kingside = position.castling.includes(white ? 'K' : 'k');
    const queenside = position.castling.includes(white ? 'Q' : 'q');
    const rook = `${side}R`;
    const enemy: Side = white ? 'b' : 'w';

    if (kingside
        && position.squares[index(5, home)] === ''
        && position.squares[index(6, home)] === ''
        && position.squares[index(7, home)] === rook
        && !attacked(position.squares, index(4, home), enemy)
        && !attacked(position.squares, index(5, home), enemy)
        && !attacked(position.squares, index(6, home), enemy))
    {
        out.push(index(6, home));
    }

    if (queenside
        && position.squares[index(1, home)] === ''
        && position.squares[index(2, home)] === ''
        && position.squares[index(3, home)] === ''
        && position.squares[index(0, home)] === rook
        && !attacked(position.squares, index(4, home), enemy)
        && !attacked(position.squares, index(3, home), enemy)
        && !attacked(position.squares, index(2, home), enemy))
    {
        out.push(index(2, home));
    }
}

export function attacked(squares: string[], target: number, bySide: Side): boolean
{
    const f = file(target);
    const r = rank(target);

    const pawnRank = bySide === 'w' ? r - 1 : r + 1;
    for (const df of [-1, 1])
    {
        const pf = f + df;
        if (onBoard(pf, pawnRank) && squares[index(pf, pawnRank)] === `${bySide}P`)
            return true;
    }

    for (const [df, dr] of KNIGHT)
    {
        const nf = f + df;
        const nr = r + dr;
        if (onBoard(nf, nr) && squares[index(nf, nr)] === `${bySide}N`)
            return true;
    }

    for (const [df, dr] of KING)
    {
        const kf = f + df;
        const kr = r + dr;
        if (onBoard(kf, kr) && squares[index(kf, kr)] === `${bySide}K`)
            return true;
    }

    return rayAttacked(squares, f, r, ROOK_DIRS, bySide, 'R')
        || rayAttacked(squares, f, r, BISHOP_DIRS, bySide, 'B');
}

function rayAttacked(squares: string[], f: number, r: number, directions: number[][], bySide: Side, slider: string): boolean
{
    for (const [df, dr] of directions)
    {
        let tf = f + df;
        let tr = r + dr;
        while (onBoard(tf, tr))
        {
            const piece = squares[index(tf, tr)];
            if (piece !== '')
            {
                if (sideOf(piece) === bySide && (typeOf(piece) === slider || typeOf(piece) === 'Q'))
                    return true;
                break;
            }
            tf += df;
            tr += dr;
        }
    }
    return false;
}

export function inCheck(squares: string[], side: Side): boolean
{
    const king = squares.indexOf(`${side}K`);
    return king >= 0 && attacked(squares, king, side === 'w' ? 'b' : 'w');
}

export function isLegal(position: Position, from: number, to: number): boolean
{
    if (from < 0 || to < 0 || from >= SQUARES || to >= SQUARES)
        return false;

    const piece = position.squares[from] ?? '';
    if (piece === '' || sideOf(piece) !== position.sideToMove)
        return false;

    if (!targets(position, from).includes(to))
        return false;

    return !inCheck(play(position, from, to).squares, sideOf(piece) as Side);
}

export function legalMoves(position: Position): Move[]
{
    const out: Move[] = [];
    for (let from = 0; from < SQUARES; from++)
    {
        const piece = position.squares[from];
        if (piece === '' || sideOf(piece) !== position.sideToMove)
            continue;

        for (const to of targets(position, from))
        {
            if (isLegal(position, from, to))
                out.push({ from, to });
        }
    }
    return out;
}

/** Board update only: the turn flips, no result is adjudicated (see `applyMove`). */
export function play(position: Position, from: number, to: number): Position
{
    const squares = [...position.squares];
    const piece = squares[from];
    const side = sideOf(piece) as Side;
    const type = typeOf(piece);
    let capture = squares[to] !== '';
    let epSquare = -1;

    if (type === 'P' && to === position.epSquare && !capture)
    {
        squares[index(file(to), rank(from))] = '';
        capture = true;
    }

    if (type === 'K' && Math.abs(file(to) - file(from)) === 2)
    {
        const home = rank(from);
        const kingside = file(to) > file(from);
        const rookFrom = index(kingside ? 7 : 0, home);
        const rookTo = index(kingside ? 5 : 3, home);
        squares[rookTo] = squares[rookFrom];
        squares[rookFrom] = '';
    }

    let placed = piece;
    if (type === 'P' && (rank(to) === 7 || rank(to) === 0))
        placed = `${side}Q`;

    squares[from] = '';
    squares[to] = placed;

    if (type === 'P' && Math.abs(rank(to) - rank(from)) === 2)
        epSquare = index(file(from), (rank(from) + rank(to)) / 2);

    return {
        squares,
        sideToMove: side === 'w' ? 'b' : 'w',
        castling: castlingAfter(position.castling, from, to, type, capture),
        epSquare,
        halfmove: type === 'P' || capture ? 0 : position.halfmove + 1,
        moveNumber: side === 'b' ? position.moveNumber + 1 : position.moveNumber
    };
}

export function applyMove(position: Position, from: number, to: number): GameState
{
    const next = play(position, from, to);
    const opponent = next.sideToMove;

    if (legalMoves(next).length === 0)
    {
        const checkmate = inCheck(next.squares, opponent);
        return {
            ...next,
            result: checkmate ? (opponent === 'w' ? 'BLACK_WIN' : 'WHITE_WIN') : 'DRAW',
            resultReason: checkmate ? 'checkmate' : 'stalemate',
            lastMove: { from, to }
        };
    }

    return { ...next, result: null, resultReason: null, lastMove: { from, to } };
}

export function resigned(game: GameState, side: Side): GameState
{
    return { ...game, result: side === 'w' ? 'BLACK_WIN' : 'WHITE_WIN', resultReason: 'resign' };
}

function castlingAfter(rights: string, from: number, to: number, type: string, capture: boolean): string
{
    let next = rights;

    if (type === 'K' && from === 4)
        next = strip(next, 'KQ');
    if (type === 'K' && from === 60)
        next = strip(next, 'kq');

    if (from === 0 || (capture && to === 0)) next = strip(next, 'Q');
    if (from === 7 || (capture && to === 7)) next = strip(next, 'K');
    if (from === 56 || (capture && to === 56)) next = strip(next, 'q');
    if (from === 63 || (capture && to === 63)) next = strip(next, 'k');

    return next === '' ? '-' : next;
}

function strip(rights: string, letters: string): string
{
    return [...rights].filter((letter) => !letters.includes(letter)).join('');
}
