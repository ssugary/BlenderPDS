import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Session } from '@collab3d/core';
import {
    AuthPage,
    FriendsPage,
    HostPage,
    JoinPage,
    Lobby,
    MenuPage,
    SocialProvider
} from '@collab3d/react-kit';

/** Keep in sync with the 0.3s fade in Lobby.tsx. */
const LEAVE_MS = 300;

export interface EditorApi {
    session: Session | null;
    /** Ends the session and returns to the lobby menu. */
    leave: () => void;
}

interface AppRoutesProps {
    onStart?: (session: Session | null) => void;
    onExit?: () => void;
    renderEditor: (api: EditorApi) => ReactNode;
}

function RouteTree({ onStart, onExit, renderEditor }: AppRoutesProps) {
    const navigate = useNavigate();
    const location = useLocation();

    const [started, setStarted] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [session, setSession] = useState<Session | null>(null);

    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const onStartRef = useRef(onStart);
    onStartRef.current = onStart;
    const onExitRef = useRef(onExit);
    onExitRef.current = onExit;

    const startingRef = useRef(false);
    const timerRef = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    const handleStart = useCallback((next: Session | null) => {
        if (startingRef.current) {
            return;
        }
        startingRef.current = true;
        onStartRef.current?.(next);
        setSession(next);
        setStarted(true);
        setLeaving(true);

        timerRef.current = window.setTimeout(() => {
            navigateRef.current('/editor');
            setLeaving(false);
            startingRef.current = false;
        }, LEAVE_MS);
    }, []);

    const endSession = useCallback(() => {
        onExitRef.current?.();
        setStarted(false);
        setSession(null);
    }, []);

    const handleLeave = useCallback(() => {
        endSession();
        navigateRef.current('/', { replace: true });
    }, [endSession]);

    useEffect(() => {
        if (started && !startingRef.current && location.pathname !== '/editor') {
            endSession();
        }
    }, [location.pathname, started, endSession]);

    return (
        <Routes>
            <Route element={<Lobby onStart={handleStart} leaving={leaving} />}>
                <Route index element={<MenuPage />} />
                <Route path="login" element={<AuthPage />} />
                <Route path="friends" element={<FriendsPage />} />
                <Route path="host" element={<HostPage />} />
                <Route path="join" element={<JoinPage />} />
            </Route>

            <Route
                path="/editor"
                element={started ? renderEditor({ session, leave: handleLeave }) : <Navigate to="/" replace />}
            />

            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    );
}

export function AppRoutes(props: AppRoutesProps) {
    return (
        <BrowserRouter>
            <SocialProvider>
                <RouteTree {...props} />
            </SocialProvider>
        </BrowserRouter>
    );
}
