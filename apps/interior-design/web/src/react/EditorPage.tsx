import { useEffect, useState } from 'react';
import { GLOBAL_BUS, Session, getSession } from '@collab3d/core';
import { ChatPanel } from '@collab3d/react-kit';
import { InteriorController } from '../core/createInteriorApp';
import { ReplicaSession } from '../collab/ReplicaSession';
import { CatalogPanel } from './CatalogPanel';
import { ConnectionState, EditorOverlay, ParticipantsPanel, RosterParticipant } from './EditorOverlay';
import { Plan2D } from './Plan2D';
import { PropertiesPanel } from './PropertiesPanel';
import { Viewport3D } from './Viewport3D';

interface EditorPageProps {
    replica: ReplicaSession;
    session: Session | null;
    onLeave: () => void;
}

const paneTitleStyle = {
    margin: 0,
    padding: '6px 10px',
    fontSize: 11,
    textTransform: 'uppercase' as const,
    letterSpacing: '0.08em',
    color: '#b9b9c6',
    background: '#202027',
    borderBottom: '1px solid #33333d'
};

/** The interior editor screen: 3D view + 2D plan + catalog + properties + participants + chat. */
export function EditorPage({ replica, session, onLeave }: EditorPageProps) {
    const [controller, setController] = useState<InteriorController | null>(null);
    const [version, setVersion] = useState(0);
    const [uiVersion, setUiVersion] = useState(0);
    const [connection, setConnection] = useState<ConnectionState>(session ? 'connecting' : 'offline');
    const [roomCode, setRoomCode] = useState<string | null>(null);
    const [roster, setRoster] = useState<RosterParticipant[]>([]);

    // Re-render panels whenever the document changes (local or remote).
    useEffect(() => {
        const unsubscribe = replica.onChange(() => setVersion((value) => value + 1));
        return unsubscribe;
    }, [replica]);

    // Selection, presence and undo availability announcements from the controller.
    useEffect(() => {
        if (!controller) {
            return;
        }
        return controller.onChange(() => setUiVersion((value) => value + 1));
    }, [controller]);

    // Keyboard shortcuts: Z undo, Y redo, Delete/Backspace removes the selected item.
    useEffect(() => {
        if (!controller) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
                return;
            }
            if (event.key === 'z' || event.key === 'Z') {
                controller.undo();
            } else if (event.key === 'y' || event.key === 'Y') {
                controller.redo();
            } else if (event.key === 'Delete' || event.key === 'Backspace') {
                const selected = controller.selectedItemId();
                if (selected) {
                    controller.removeItem(selected);
                }
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [controller]);

    // Connection state comes from the transport: any frame means online, a close is offline.
    useEffect(() => {
        if (!session) {
            setConnection('offline');
            return;
        }
        const transport = session.transport;
        setConnection('connecting');
        const onMessage = () => setConnection('online');
        const onClose = () => setConnection('offline');
        transport.onMessage(onMessage);
        transport.onClose(onClose);
        return () => {
            transport.offMessage(onMessage);
            transport.offClose(onClose);
        };
    }, [session]);

    // Roster (who is connected) comes from the server's session_roster frames.
    useEffect(() => {
        if (!session) {
            setRoster([]);
            return;
        }
        const transport = session.transport;
        const onMessage = (data: any) => {
            if (data?.type === 'session_roster' && Array.isArray(data.participants)) {
                setRoster(data.participants.map((participant: any) => ({
                    userId: Number(participant.userId),
                    nickname: String(participant.nickname ?? ''),
                    active: Boolean(participant.active)
                })));
            }
        };
        transport.onMessage(onMessage);
        return () => transport.offMessage(onMessage);
    }, [session]);

    // Room code for the header (the lobby already showed it; here it is loaded by id).
    useEffect(() => {
        if (!session || session.sessionId === undefined) {
            setRoomCode(null);
            return;
        }
        let cancelled = false;
        getSession(session.sessionId)
            .then((room) => {
                if (!cancelled) {
                    setRoomCode(room.code);
                }
            })
            .catch(() => { /* the header falls back to the session id */ });
        return () => { cancelled = true; };
    }, [session]);

    // Error frames also raise a toast; the controller already rolls back and asks for catch-up.
    useEffect(() => {
        const handler = (code: string) => GLOBAL_BUS.emit('ui:toast', code);
        GLOBAL_BUS.on('interior:error', handler);
        return () => GLOBAL_BUS.off('interior:error', handler);
    }, []);

    void uiVersion;

    const selectedItemId = controller ? controller.selectedItemId() : null;
    const peers = controller ? controller.peers() : [];

    return (
        <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column' }}>
            <EditorOverlay
                session={session}
                roomCode={roomCode}
                connection={connection}
                controller={controller}
                canUndo={controller ? controller.canUndo() : false}
                canRedo={controller ? controller.canRedo() : false}
                onLeave={onLeave}
            />

            <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
                <aside
                    style={{
                        width: 230,
                        flexShrink: 0,
                        borderRight: '1px solid #33333d',
                        background: '#1b1b21',
                        overflowY: 'auto',
                        padding: 12
                    }}
                >
                    <CatalogPanel controller={controller} />
                </aside>

                <main style={{ flex: 1, display: 'flex', minWidth: 0, gap: 8, padding: 8 }}>
                    <section
                        style={{
                            flex: 1,
                            minWidth: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            border: '1px solid #33333d',
                            borderRadius: 8,
                            overflow: 'hidden'
                        }}
                    >
                        <h3 style={paneTitleStyle}>Vista 3D</h3>
                        <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
                            <Viewport3D replica={replica} session={session} onController={setController} />
                        </div>
                    </section>

                    <section
                        style={{
                            flex: 1,
                            minWidth: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            border: '1px solid #33333d',
                            borderRadius: 8,
                            overflow: 'hidden'
                        }}
                    >
                        <h3 style={paneTitleStyle}>Planta 2D</h3>
                        <div style={{ flex: 1, minHeight: 0 }}>
                            <Plan2D
                                replica={replica}
                                controller={controller}
                                version={version}
                                selectedItemId={selectedItemId}
                                peers={peers}
                            />
                        </div>
                    </section>
                </main>

                <aside
                    style={{
                        width: 310,
                        flexShrink: 0,
                        borderLeft: '1px solid #33333d',
                        background: '#1b1b21',
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: 0
                    }}
                >
                    <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 18 }}>
                        <PropertiesPanel
                            replica={replica}
                            controller={controller}
                            selectedItemId={selectedItemId}
                            version={version}
                        />
                        <ParticipantsPanel
                            session={session}
                            replica={replica}
                            peers={peers}
                            roster={roster}
                            version={version + uiVersion}
                        />
                    </div>

                    {session && (
                        <div style={{ position: 'relative', height: 230, flexShrink: 0, borderTop: '1px solid #33333d' }}>
                            <ChatPanel session={session} />
                        </div>
                    )}
                </aside>
            </div>
        </div>
    );
}
