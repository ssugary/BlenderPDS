import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { PlanMoveTool } from '../tool/PlanMoveTool';
import { InteriorController } from '../core/createInteriorApp';
import { computePlanLayout, drawPlan, pickItemAt, worldFromCanvas } from '../collab/PlanProjector';
import { PeerPresence } from '../collab/PresenceService';
import { ReplicaSession } from '../collab/ReplicaSession';
import { roomOf } from '../collab/interiorState';
import { Vec3 } from '../collab/Operation';

interface Plan2DProps {
    replica: ReplicaSession;
    controller: InteriorController | null;
    version: number;
    selectedItemId: string | null;
    peers: readonly PeerPresence[];
}

/**
 * 2D floor plan: same DocumentState as the 3D view. Click selects (shared through
 * presence) and dragging commits one set_transform on release.
 */
export function Plan2D({ replica, controller, version, selectedItemId, peers }: Plan2DProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const moveToolRef = useRef(new PlanMoveTool());
    const draggingRef = useRef<string | null>(null);
    const [draft, setDraft] = useState<{ itemId: string; position: Vec3 } | null>(null);
    const [size, setSize] = useState({ width: 0, height: 0 });

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) {
            return;
        }
        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            setSize({ width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) });
        };
        const observer = new ResizeObserver(resize);
        observer.observe(canvas);
        resize();
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || size.width === 0 || size.height === 0) {
            return;
        }
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(size.width * ratio);
        canvas.height = Math.round(size.height * ratio);
        const context = canvas.getContext('2d');
        if (!context) {
            return;
        }
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        drawPlan(context, size.width, size.height, replica.state, {
            selectedItemId,
            peers,
            draft
        });
    }, [replica, version, selectedItemId, peers, draft, size]);

    const localPoint = (event: ReactPointerEvent<HTMLCanvasElement>): { x: number; y: number; width: number; height: number } => {
        const rect = event.currentTarget.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top,
            width: Math.max(1, rect.width),
            height: Math.max(1, rect.height)
        };
    };

    const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!controller || event.button !== 0) {
            return;
        }
        const point = localPoint(event);
        const room = roomOf(replica.state);
        const layout = computePlanLayout(room, point.width, point.height);
        const item = pickItemAt(replica.state, layout, point.x, point.y);
        if (!item) {
            controller.select(null);
            return;
        }

        controller.select(item.id);
        const [worldX, worldZ] = worldFromCanvas(point.x, point.y, layout);
        moveToolRef.current.begin(item, worldX, worldZ);
        draggingRef.current = item.id;
        setDraft({ itemId: item.id, position: item.transform.position });
        event.currentTarget.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!draggingRef.current) {
            return;
        }
        const point = localPoint(event);
        const room = roomOf(replica.state);
        const layout = computePlanLayout(room, point.width, point.height);
        const [worldX, worldZ] = worldFromCanvas(point.x, point.y, layout);
        const preview = moveToolRef.current.move(worldX, worldZ, room);
        if (preview) {
            setDraft({ itemId: draggingRef.current, position: preview });
        }
    };

    const finishDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
        if (!draggingRef.current) {
            return;
        }
        const result = moveToolRef.current.end();
        draggingRef.current = null;
        setDraft(null);
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
        }
        if (result && controller) {
            controller.moveItem(result.itemId, result.after);
        }
    };

    const cancelDrag = () => {
        moveToolRef.current.cancel();
        draggingRef.current = null;
        setDraft(null);
    };

    return (
        <canvas
            ref={canvasRef}
            style={{ width: '100%', height: '100%', display: 'block', cursor: 'crosshair', touchAction: 'none' }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={cancelDrag}
        />
    );
}
