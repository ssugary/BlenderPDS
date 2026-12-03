import { useCallback, useState } from 'react';
import {
    ApiSession,
    ApiUser,
    Session,
    WebSocketTransport,
    createSession,
    endSession,
    getOpenSession,
    getSessionByCode,
    joinSession,
    leaveSession,
    login,
    register
} from '@collab3d/core';
import { ReplicaSession } from '../chess/ReplicaSession';
import { Side } from '../chess/types';
import { BoardView } from './BoardView';

type Phase = 'login' | 'lobby' | 'game';

/**
 * Sign in, open a room (the code is the invitation) and play.
 *
 * No router and no social screens: this instance exists to show server authority in a
 * turn-based game, so the shell stays as small as it can while still exercising the real
 * REST/WebSocket flow (cookie session, CSRF, handshake, catch-up).
 */
export function App()
{
    const [phase, setPhase] = useState<Phase>('login');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const [user, setUser] = useState<ApiUser | null>(null);
    const [match, setMatch] = useState<ApiSession | null>(null);
    const [session, setSession] = useState<Session | null>(null);
    const [replica, setReplica] = useState<ReplicaSession | null>(null);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [nickname, setNickname] = useState('');
    const [joinCode, setJoinCode] = useState('');
    const [registered, setRegistered] = useState(false);

    const guard = useCallback(async (work: () => Promise<void>) =>
    {
        setError('');
        setBusy(true);
        try
        {
            await work();
        }
        catch (problem)
        {
            setError(problem instanceof Error ? problem.message : 'Algo falhou.');
        }
        finally
        {
            setBusy(false);
        }
    }, []);

    const signIn = () => guard(async () =>
    {
        const signed = await login(email.trim(), password);
        setUser(signed);
        setPhase('lobby');
    });

    const signUp = () => guard(async () =>
    {
        await register(nickname.trim(), email.trim(), password);
        setRegistered(true);
    });

    const connect = (api: ApiSession, role: 'host' | 'guest', code: string) =>
    {
        const transport = new WebSocketTransport(WebSocketTransport.urlFor(api.id, code));
        setSession({ role, transport, sessionId: api.id, userId: user?.id });
        setReplica(new ReplicaSession());
        setMatch(api);
        setPhase('game');
    };

    const host = () => guard(async () =>
    {
        // A host may only have one open room: resume it instead of failing with 409.
        const api = (await getOpenSession()) ?? (await createSession());
        await joinSession(api.id, api.code);
        connect(api, 'host', api.code);
    });

    const join = () => guard(async () =>
    {
        const code = joinCode.trim().toUpperCase();
        const found = await getSessionByCode(code);
        await joinSession(found.id, code);
        connect(found, 'guest', code);
    });

    const leave = useCallback(async () =>
    {
        if (match && session)
        {
            try
            {
                // Ending is the host's call; a guest only leaves.
                if (session.role === 'host')
                    await endSession(match.id);
                else
                    await leaveSession(match.id);
            }
            catch
            {
                // Never trap the user in a finished match.
            }
        }

        session?.transport.close();
        setSession(null);
        setReplica(null);
        setMatch(null);
        setPhase('lobby');
    }, [match, session]);

    if (phase === 'game' && match && session && replica && user)
    {
        const mySide: Side = user.id === match.hostId ? 'w' : 'b';
        return <BoardView replica={replica} session={session} mySide={mySide} onLeave={leave} />;
    }

    return (
        <div style={pageStyle}>
            <h1 style={{ fontSize: 24, margin: 0 }}>Xadrez colaborativo</h1>

            {phase === 'login' && (
                <div style={cardStyle}>
                    <label style={labelStyle}>E-mail</label>
                    <input style={inputStyle} value={email} onChange={(e) => setEmail(e.target.value)} />

                    <label style={labelStyle}>Senha</label>
                    <input style={inputStyle} type="password" value={password}
                        onChange={(e) => setPassword(e.target.value)} />

                    <button style={buttonStyle} onClick={signIn} disabled={busy}>Entrar</button>

                    <hr style={{ width: '100%', borderColor: '#333' }} />

                    <label style={labelStyle}>Apelido (cadastro)</label>
                    <input style={inputStyle} value={nickname} onChange={(e) => setNickname(e.target.value)} />
                    <button style={ghostButtonStyle} onClick={signUp} disabled={busy}>
                        Criar conta
                    </button>

                    {registered && (
                        <p style={hintStyle}>
                            Conta criada. Confirme o e-mail no Mailpit (http://localhost:8025) e entre.
                        </p>
                    )}
                </div>
            )}

            {phase === 'lobby' && (
                <div style={cardStyle}>
                    <p style={hintStyle}>Conectado como {user?.nickname}.</p>

                    <button style={buttonStyle} onClick={host} disabled={busy}>
                        Criar partida (você joga de brancas)
                    </button>

                    <label style={labelStyle}>Entrar com o código</label>
                    <input style={inputStyle} value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value)} placeholder="ex.: A1B2C3D4E5" />
                    <button style={buttonStyle} onClick={join} disabled={busy || joinCode.trim() === ''}>
                        Entrar na partida
                    </button>
                </div>
            )}

            {match && phase === 'game' && (
                <p style={hintStyle}>Sala {match.code}</p>
            )}

            {error !== '' && <p style={{ ...hintStyle, color: '#ff9b9b' }}>{error}</p>}
        </div>
    );
}

const pageStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    height: '100%',
    padding: 24,
    boxSizing: 'border-box'
};

const cardStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
    width: 'min(360px, 92vw)',
    padding: 20,
    background: '#1e1e24',
    border: '1px solid #333',
    borderRadius: 10
};

const labelStyle: React.CSSProperties = { fontSize: 12, color: '#9a9aa6' };

const inputStyle: React.CSSProperties = {
    padding: '8px 10px',
    background: '#14141a',
    color: '#eee',
    border: '1px solid #3a3a44',
    borderRadius: 6
};

const buttonStyle: React.CSSProperties = {
    padding: '10px 14px',
    background: '#e8863a',
    color: '#111',
    border: 'none',
    borderRadius: 6,
    fontWeight: 'bold'
};

const ghostButtonStyle: React.CSSProperties = {
    ...buttonStyle,
    background: '#2e2e36',
    color: '#eee',
    border: '1px solid #5a5a66'
};

const hintStyle: React.CSSProperties = { fontSize: 13, color: '#9a9aa6', margin: 0 };
