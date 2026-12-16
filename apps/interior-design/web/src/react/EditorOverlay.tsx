import { Session } from '@collab3d/core';
import { catalogItem } from '../catalog/catalog';
import { InteriorController } from '../core/createInteriorApp';
import { PeerPresence, nicknameFromSiteId } from '../collab/PresenceService';
import { ReplicaSession } from '../collab/ReplicaSession';
import { itemById } from '../collab/interiorState';

export type ConnectionState = 'online' | 'connecting' | 'offline';

export interface RosterParticipant {
    userId: number;
    nickname: string;
    active: boolean;
}

interface EditorOverlayProps {
    session: Session | null;
    roomCode: string | null;
    connection: ConnectionState;
    controller: InteriorController | null;
    canUndo: boolean;
    canRedo: boolean;
    onLeave: () => void;
}

const CONNECTION_LABEL: Record<ConnectionState, string> = {
    online: 'Conectado',
    connecting: 'Conectando...',
    offline: 'Offline'
};

const CONNECTION_COLOR: Record<ConnectionState, string> = {
    online: '#3ddc84',
    connecting: '#f4d35e',
    offline: '#ff6b6b'
};

/** Top bar of the editor: room code, connection state, undo/redo and leave. */
export function EditorOverlay({ session, roomCode, connection, controller, canUndo, canRedo, onLeave }: EditorOverlayProps) {
    const copyCode = () => {
        if (roomCode) {
            navigator.clipboard?.writeText(roomCode);
        }
    };

    return (
        <header
            style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '8px 14px',
                background: '#202027',
                borderBottom: '1px solid #33333d',
                flexShrink: 0
            }}
        >
            <h1 style={{ fontSize: 15, letterSpacing: '0.06em', textTransform: 'uppercase', marginRight: 8 }}>
                Design de Interiores
            </h1>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span style={{ color: '#9a9aa6' }}>Código da sala:</span>
                <code style={{ padding: '2px 7px', background: '#14141a', borderRadius: 4, userSelect: 'all' }}>
                    {roomCode ?? (session?.sessionId !== undefined ? `#${session.sessionId}` : 'offline')}
                </code>
                {roomCode && <button style={{ padding: '3px 8px', fontSize: 11 }} onClick={copyCode}>Copiar</button>}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                <span
                    style={{
                        width: 9,
                        height: 9,
                        borderRadius: '50%',
                        background: CONNECTION_COLOR[connection],
                        display: 'inline-block'
                    }}
                />
                {CONNECTION_LABEL[connection]}
            </div>

            <div style={{ flex: 1 }} />

            <button disabled={!controller || !canUndo} onClick={() => controller?.undo()} title="Desfazer (Z)">Desfazer</button>
            <button disabled={!controller || !canRedo} onClick={() => controller?.redo()} title="Refazer (Y)">Refazer</button>
            <span style={{ fontSize: 11, color: '#9a9aa6' }}>
                {session ? (session.role === 'host' ? 'Host' : 'Convidado') : 'Local'}
            </span>
            <button onClick={onLeave} style={{ background: '#5a2b2b', borderColor: '#8a3a3a' }}>Sair</button>
        </header>
    );
}

interface ParticipantsPanelProps {
    session: Session | null;
    replica: ReplicaSession;
    peers: readonly PeerPresence[];
    roster: readonly RosterParticipant[];
    version: number;
}

/** Who is online and which item each participant has selected (from presence). */
export function ParticipantsPanel({ session, replica, peers, roster, version }: ParticipantsPanelProps) {
    void version;

    const selfNickname = nicknameFromSiteId(replica.clock.id);
    const activeRoster = roster.filter((participant) => participant.active);
    const names = activeRoster.length > 0
        ? activeRoster.map((participant) => participant.nickname)
        : session
            ? [selfNickname, ...peers.map((peer) => peer.nickname)]
            : [selfNickname];

    for (const peer of peers) {
        if (!names.some((name) => name.toLowerCase() === peer.nickname.toLowerCase())) {
            names.push(peer.nickname);
        }
    }

    const selectionOf = (nickname: string): string | null => {
        const peer = peers.find((candidate) => candidate.nickname.toLowerCase() === nickname.toLowerCase());
        if (!peer?.selectedItemId) {
            return null;
        }
        const item = itemById(replica.state, peer.selectedItemId);
        if (!item) {
            return null;
        }
        return catalogItem(item.catalogId)?.name ?? item.catalogId;
    };

    return (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <h2 style={{ fontSize: 14, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#c9c9d4' }}>
                {`Participantes online (${names.length})`}
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {names.map((name) => {
                    const selected = selectionOf(name);
                    const isSelf = name.toLowerCase() === selfNickname.toLowerCase();
                    return (
                        <div
                            key={name}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                padding: '5px 8px',
                                background: '#25252d',
                                borderRadius: 6,
                                fontSize: 12
                            }}
                        >
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3ddc84', display: 'inline-block' }} />
                            <span style={{ fontWeight: isSelf ? 'bold' : 'normal' }}>
                                {isSelf ? `${name} (você)` : name}
                            </span>
                            <span style={{ marginLeft: 'auto', color: selected ? '#ffd166' : '#8a8a98', fontSize: 11 }}>
                                {selected ? `selecionou: ${selected}` : 'sem seleção'}
                            </span>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}
