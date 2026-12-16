import { useEffect, useRef } from 'react';
import { Session } from '@collab3d/core';
import { createInteriorApp, InteriorController } from '../core/createInteriorApp';
import { ReplicaSession } from '../collab/ReplicaSession';

/** A press-and-release further apart than this is a camera drag, not a selection click. */
const CLICK_DRAG_TOLERANCE_PX = 5;

interface Viewport3DProps {
    replica: ReplicaSession;
    session: Session | null;
    onController: (controller: InteriorController | null) => void;
}

/**
 * Mounts the interior 3D viewport inside React. The collaboration app is built once per
 * replica/session and disposed on unmount (StrictMode mounts twice in development).
 * The canvas is resized to its container instead of the window so the 3D view and the
 * 2D plan can sit side by side.
 */
export function Viewport3D({ replica, session, onController }: Viewport3DProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const onControllerRef = useRef(onController);
    onControllerRef.current = onController;

    useEffect(() => {
        const container = containerRef.current;
        if (!container) {
            return;
        }

        let controller: InteriorController | null = null;
        const app = createInteriorApp(container, replica, session, {
            onReady: (ready) => {
                controller = ready;
                onControllerRef.current(ready);
            }
        });

        const canvas = app.host.renderEngine.renderer.domElement;
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.display = 'block';

        const resize = () => {
            const width = Math.max(1, container.clientWidth);
            const height = Math.max(1, container.clientHeight);
            // updateStyle=true: the renderer must size the canvas element to this pane,
            // not to the window. Otherwise the 3D canvas spills over the 2D plan when
            // the window is resized (RenderEngine resizes to window.innerWidth).
            app.host.renderEngine.renderer.setSize(width, height, true);
            app.host.cameraManager.camera.aspect = width / height;
            app.host.cameraManager.camera.updateProjectionMatrix();
        };
        let resizeFrame = 0;
        const scheduleResize = () => {
            resize();
            // RenderEngine also listens to window resize and resizes to window.innerWidth;
            // reapply on the next frame so the 3D canvas ends up matching this pane.
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(resize);
        };
        const observer = new ResizeObserver(resize);
        observer.observe(container);
        window.addEventListener('resize', scheduleResize);
        scheduleResize();

        let pressedAt = { x: 0, y: 0 };
        const onPointerDown = (event: PointerEvent) => {
            if (event.button === 0) {
                pressedAt = { x: event.clientX, y: event.clientY };
            }
        };
        const onPointerUp = (event: PointerEvent) => {
            if (event.button !== 0 || !controller) {
                return;
            }
            if (Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > CLICK_DRAG_TOLERANCE_PX) {
                return;
            }
            const rect = canvas.getBoundingClientRect();
            controller.pickAt({
                x: ((event.clientX - rect.left) / rect.width) * 2 - 1,
                y: -((event.clientY - rect.top) / rect.height) * 2 + 1
            });
        };

        canvas.addEventListener('pointerdown', onPointerDown);
        canvas.addEventListener('pointerup', onPointerUp);
        app.start();

        return () => {
            canvas.removeEventListener('pointerdown', onPointerDown);
            canvas.removeEventListener('pointerup', onPointerUp);
            window.removeEventListener('resize', scheduleResize);
            cancelAnimationFrame(resizeFrame);
            observer.disconnect();
            app.dispose();
            onControllerRef.current(null);
        };
    }, [replica, session]);

    return <div ref={containerRef} style={{ position: 'absolute', inset: 0 }} />;
}
