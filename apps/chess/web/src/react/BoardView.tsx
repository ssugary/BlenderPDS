import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createCollabApp, Session } from '@collab3d/core';
import { ReplicaSession } from '../chess/ReplicaSession';
import { legalTargets, replay } from '../chess/game';
import { isOperation } from '../chess/operations';
import { coordinate } from '../chess/rules';
import { GameState, Side } from '../chess/types';
import { BoardProjector } from '../projection/BoardProjector';

/** A press-and-release further apart than this is a camera orbit, not a click. */
const CLICK_TOLERANCE_PX = 5;

interface BoardViewProps
{
    replica: ReplicaSession;
    session: Session;
    mySide: Side;
    code: string;
    onLeave: () => void;
}

const describeError = (code: string): string =>
{
    switch (code)
    {
        case 'OP_REJECTED': return 'O servidor recusou o lance.';
        case 'ILLEGAL_MOVE': return 'Lance ilegal.';
        case 'NOT_YOUR_TURN': return 'Não é a sua vez.';
        case 'GAME_OVER': return 'A partida já terminou.';
        case 'RATE_LIMITED': return 'Muitas mensagens; aguarde um instante.';
        default: return `O servidor respondeu ${code}.`;
    }
};

/**
 * Mounts the collaboration app for this match.
 *
 * The framework owns the renderer, the camera and the socket; this component owns the
 * interaction (pick a piece, pick a destination) and the two things a chess client has to
 * add by hand: it validates before sending, and it rolls back what the server never
 * acknowledged.
 */
export function BoardView({ replica, session, mySide, code, onLeave }: BoardViewProps)
{
    const containerRef = useRef<HTMLDivElement>(null);
    const projectorRef = useRef<BoardProjector | null>(null);

    const [game, setGame] = useState<GameState>(() => replay(replica.all).game);
    const [selected, setSelected] = useState<number | null>(null);
    const [notice, setNotice] = useState('');

    const gameRef = useRef(game);
    const selectedRef = useRef(selected);
    gameRef.current = game;
    selectedRef.current = selected;

    const targets = useMemo(() => legalTargets(game, selected), [game, selected]);

    /** A click on a square: extend a move, start one, or clear the selection. */
    const clickSquare = useCallback((square: number) =>
    {
        // Read the log, not the last render: a second click before React re-renders
        // must not resend the move that just flipped the turn. That duplicate used to
        // reach the server and come back as NOT_YOUR_TURN.
        const current = replay(replica.all).game;
        if (current.result !== null)
            return;

        if (current.sideToMove !== mySide)
        {
            setSelected(null);
            selectedRef.current = null;
            return;
        }

        const selection = selectedRef.current;
        if (selection !== null && legalTargets(current, selection).includes(square))
        {
            replica.commit({
                kind: 'move',
                from: coordinate(selection),
                to: coordinate(square)
            });
            // Keep the refs in step with the log immediately; state updates are async.
            selectedRef.current = null;
            gameRef.current = replay(replica.all).game;
            setSelected(null);
            setNotice('');
            return;
        }

        const piece = current.squares[square];
        const mine = piece !== '' && piece[0] === mySide;
        selectedRef.current = mine ? square : null;
        setSelected(mine ? square : null);
    }, [replica, mySide]);

    // Everything that is not a new game state: subscribe to the log, redraw on change.
    useEffect(() =>
    {
        const unsubscribe = replica.onChange((reset) =>
        {
            setGame(replay(replica.all).game);
            // A real log advance means the refusal is history. A rollback (`reset`)
            // is the refusal itself, so it must keep the message visible.
            if (!reset)
                setNotice('');
        });
        return unsubscribe;
    }, [replica]);

    useEffect(() =>
    {
        const unsubscribe = replica.onServerError((code) =>
        {
            setNotice(describeError(code));
            if (replica.rollbackUnconfirmed())
            {
                setGame(replay(replica.all).game);
                setSelected(null);
                selectedRef.current = null;
            }

            // A refusal can also mean this replica missed a relay. Ask the server for
            // what is missing, so the turn heals without a page reload.
            session.transport.send({
                type: 'sync_hello',
                vv: replica.log.versionVector()
            });
        });
        return unsubscribe;
    }, [replica, session]);

    // The 3D app is built once per replica/session and disposed on unmount (StrictMode
    // mounts twice in development, and a second loop would double every frame).
    useEffect(() =>
    {
        const container = containerRef.current;
        if (!container)
            return;

        const app = createCollabApp({
            container,
            replica,
            session,
            // The app owns the wire rule for its kinds; snapshots stay off (the log is the
            // board, and the server rebuilds its own state from it).
            syncPolicy: { validateOperation: isOperation, snapshotIntervalMs: 0 },
            messages: [
                {
                    type: 'sync_ack',
                    validate: (payload) => typeof payload?.siteId === 'string' && Number.isInteger(payload?.lamport),
                    handle: (payload: { siteId: string; lamport: number }) =>
                    {
                        replica.confirm(payload.siteId, payload.lamport);
                        // A stored move means the previous refusal is no longer the
                        // state of the game; do not leave a stale error on screen.
                        setNotice('');
                    }
                },
                {
                    type: 'error',
                    validate: (payload) => typeof payload?.code === 'string',
                    handle: (payload: { code: string }) => replica.failWith(payload.code)
                }
            ],
            mount: ({ host }) =>
            {
                const projector = new BoardProjector(host);
                projectorRef.current = projector;
                projector.render(gameRef.current, null, []);

                const canvas = host.renderEngine.renderer.domElement;
                let pressedAt = { x: 0, y: 0 };

                const onPointerDown = (event: PointerEvent) =>
                {
                    if (event.button === 0)
                        pressedAt = { x: event.clientX, y: event.clientY };
                };

                const onPointerUp = (event: PointerEvent) =>
                {
                    if (event.button !== 0)
                        return;
                    if (Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > CLICK_TOLERANCE_PX)
                        return;

                    const rect = canvas.getBoundingClientRect();
                    const square = projector.pick({
                        x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
                        y: -((event.clientY - rect.top) / rect.height) * 2 + 1
                    });

                    if (square !== null)
                        clickSquare(square);
                };

                canvas.addEventListener('pointerdown', onPointerDown);
                canvas.addEventListener('pointerup', onPointerUp);

                return {
                    dispose: () =>
                    {
                        canvas.removeEventListener('pointerdown', onPointerDown);
                        canvas.removeEventListener('pointerup', onPointerUp);
                        projector.dispose();
                        projectorRef.current = null;
                    }
                };
            }
        });

        app.start();
        return () => app.dispose();
    }, [replica, session, clickSquare]);

    // Repaint when the derived state changes (pieces, selection, legal targets).
    useEffect(() =>
    {
        projectorRef.current?.render(game, selected, targets);
    }, [game, selected, targets]);

    const turnLabel = game.result !== null
        ? resultLabel(game, mySide)
        : game.sideToMove === mySide ? 'Sua vez' : 'Vez do adversário';

    const resign = () =>
    {
        if (game.result !== null)
            return;
        if (window.confirm('Desistir desta partida?'))
            replica.commit({ kind: 'resign', side: mySide });
    };

    return (
        <div style={{ position: 'fixed', inset: 0 }}>
            <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />

            <div style={overlayStyle}>
                <div style={panelStyle}>
                    <div style={{ fontSize: 18, fontWeight: 'bold' }}>{turnLabel}</div>
                    <div style={{ color: '#9a9aa6', fontSize: 13 }}>
                        Você joga com as {mySide === 'w' ? 'brancas' : 'negras'}
                    </div>
                    <div style={{ fontSize: 13 }}>
                        Código da sala: <strong style={{ userSelect: 'all' }}>{code}</strong>
                    </div>
                    {notice !== '' && <div style={{ color: '#ff9b9b', fontSize: 13 }}>{notice}</div>}
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                        <button onClick={resign} disabled={game.result !== null}>Desistir</button>
                        <button onClick={onLeave}>Sair</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

function resultLabel(game: GameState, mySide: Side): string
{
    if (game.result === 'DRAW')
        return `Empate (${game.resultReason ?? 'sem lances'})`;

    const whiteWon = game.result === 'WHITE_WIN';
    const iWon = whiteWon === (mySide === 'w');
    const reason = game.resultReason === 'checkmate' ? 'xeque-mate' : 'desistência';
    return iWon ? `Você venceu (${reason})` : `Você perdeu (${reason})`;
}

const overlayStyle: React.CSSProperties = {
    position: 'absolute',
    top: 16,
    left: 16,
    pointerEvents: 'none'
};

const panelStyle: React.CSSProperties = {
    pointerEvents: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: 4,
    padding: 14,
    minWidth: 220,
    background: 'rgba(20, 20, 24, 0.82)',
    border: '1px solid #3a3a44',
    borderRadius: 8
};
