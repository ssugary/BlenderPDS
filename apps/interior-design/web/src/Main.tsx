import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { endSession, leaveSession, Session } from '@collab3d/core';
import { Toast } from '@collab3d/react-kit';
import { ReplicaSession } from './collab/ReplicaSession';
import { buildSnapshotEnvelope, hasSnapshotContent } from './collab/SceneSnapshot';
import { AppRoutes } from './react/AppRoutes';
import { EditorPage } from './react/EditorPage';

/** The host publishes a materialisation with appType + canonical checksum this often. */
const SNAPSHOT_INTERVAL_MS = 15_000;
/** Small wait so the last snapshot frame is on the wire before the session is closed. */
const SNAPSHOT_SETTLE_MS = 150;

interface Boot {
    replica: ReplicaSession;
    session: Session | null;
}

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Nickname from the react-kit's cached signed-in user (used only as a display prefix). */
function storedNickname(): string {
    try {
        const raw = localStorage.getItem('blenderpds:user');
        if (raw) {
            const parsed = JSON.parse(raw) as { name?: unknown };
            if (typeof parsed.name === 'string' && parsed.name.trim().length > 0) {
                return parsed.name.trim();
            }
        }
    } catch {
        // Storage may be blocked; fall back to a generic name.
    }
    return 'visitante';
}

/** Site id `nickname~random`: unique per tab and readable in the presence list. */
function buildSiteId(): string {
    const prefix = storedNickname()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 30) || 'visitante';

    const bytes = new Uint8Array(4);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let index = 0; index < bytes.length; index++) {
            bytes[index] = Math.floor(Math.random() * 256);
        }
    }
    const suffix = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${prefix}~${suffix}`;
}

function App() {
    const [boot, setBoot] = useState<Boot | null>(null);
    const bootRef = useRef<Boot | null>(boot);
    bootRef.current = boot;

    const sendSnapshot = useCallback(async () => {
        const current = bootRef.current;
        if (!current || !current.session || current.session.role !== 'host') {
            return;
        }
        if (!hasSnapshotContent(current.replica)) {
            return;
        }
        try {
            const envelope = await buildSnapshotEnvelope(current.replica);
            current.session.transport.send({ type: 'scene_snapshot', snapshot: envelope });
        } catch {
            // If the snapshot cannot be computed (no crypto.subtle), the log still wins.
        }
    }, []);

    useEffect(() => {
        if (!boot) {
            return;
        }
        const timer = window.setInterval(() => { void sendSnapshot(); }, SNAPSHOT_INTERVAL_MS);
        return () => window.clearInterval(timer);
    }, [boot, sendSnapshot]);

    const onExit = useCallback(async () => {
        await sendSnapshot();
        const current = bootRef.current;
        if (current?.session?.sessionId !== undefined) {
            await sleep(SNAPSHOT_SETTLE_MS);
            try {
                // Ending is the host's call; a guest only leaves.
                if (current.session.role === 'host') {
                    await endSession(current.session.sessionId);
                } else {
                    await leaveSession(current.session.sessionId);
                }
            } catch {
                // Leaving must never trap the user in the editor.
            }
        }
        current?.session?.transport.close();
        setBoot(null);
    }, [sendSnapshot]);

    return (
        <>
            <AppRoutes
                onStart={(session) => setBoot({ replica: new ReplicaSession(buildSiteId()), session })}
                onExit={() => { void onExit(); }}
                renderEditor={({ leave }) => boot && (
                    <EditorPage replica={boot.replica} session={boot.session} onLeave={leave} />
                )}
            />
            <Toast />
        </>
    );
}

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <App />
    </StrictMode>
);
