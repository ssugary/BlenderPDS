import { catalogItem } from '../catalog/catalog';
import { PeerPresence } from './PresenceService';
import { DocumentSource, InteriorItem, itemsOf, roomOf } from './interiorState';
import { RoomState, Vec3 } from './Operation';

/**
 * 2D floor-plan projection. It draws from the same DocumentState facade as the 3D
 * projector: floor, walls and furniture, with stable colours per peer so a remote
 * selection is highlighted in both views.
 */

const MARGIN = 18;
const WALL_PX = 6;

export interface PlanLayout {
    room: RoomState;
    width: number;
    height: number;
    scale: number;
    offsetX: number;
    offsetY: number;
}

export interface PlanOptions {
    selectedItemId: string | null;
    peers: readonly PeerPresence[];
    /** Position preview while a local drag is in progress (nothing is committed yet). */
    draft?: { itemId: string; position: Vec3 } | null;
}

export interface PlanRect {
    item: InteriorItem;
    centerX: number;
    centerY: number;
    width: number;
    height: number;
}

export function computePlanLayout(room: RoomState, canvasWidth: number, canvasHeight: number): PlanLayout {
    const availableWidth = Math.max(1, canvasWidth - MARGIN * 2);
    const availableHeight = Math.max(1, canvasHeight - MARGIN * 2);
    const scale = Math.min(availableWidth / room.width, availableHeight / room.depth);
    const drawingWidth = room.width * scale;
    const drawingHeight = room.depth * scale;
    return {
        room,
        width: canvasWidth,
        height: canvasHeight,
        scale,
        offsetX: (canvasWidth - drawingWidth) / 2,
        offsetY: (canvasHeight - drawingHeight) / 2
    };
}

export function canvasFromWorld(worldX: number, worldZ: number, layout: PlanLayout): [number, number] {
    return [
        layout.offsetX + (worldX + layout.room.width / 2) * layout.scale,
        layout.offsetY + (worldZ + layout.room.depth / 2) * layout.scale
    ];
}

export function worldFromCanvas(canvasX: number, canvasY: number, layout: PlanLayout): [number, number] {
    return [
        (canvasX - layout.offsetX) / layout.scale - layout.room.width / 2,
        (canvasY - layout.offsetY) / layout.scale - layout.room.depth / 2
    ];
}

export function peerColor(siteId: string): string {
    let hash = 0;
    for (const character of siteId) {
        hash = (hash * 31 + character.charCodeAt(0)) % 360;
    }
    return `hsl(${hash} 80% 60%)`;
}

/** Footprint of one item in the plan, already rotated (canvas rotation = -rotation.y). */
export function itemRect(item: InteriorItem, layout: PlanLayout, position?: Vec3): PlanRect {
    const catalog = catalogItem(item.catalogId);
    const dimensions = catalog?.dimensions ?? { width: 0.5, depth: 0.5, height: 0.5 };
    const [centerX, centerY] = canvasFromWorld(position ? position[0] : item.transform.position[0],
        position ? position[2] : item.transform.position[2], layout);
    return {
        item,
        centerX,
        centerY,
        width: dimensions.width * item.transform.scale[0] * layout.scale,
        height: dimensions.depth * item.transform.scale[2] * layout.scale
    };
}

/** Hit test in world space against the rotated footprint; last drawn item wins. */
export function pickItemAt(
    source: DocumentSource,
    layout: PlanLayout,
    canvasX: number,
    canvasY: number
): InteriorItem | null {
    const [worldX, worldZ] = worldFromCanvas(canvasX, canvasY, layout);
    const drawOrder = drawOrderOf(itemsOf(source));

    for (let index = drawOrder.length - 1; index >= 0; index--) {
        const item = drawOrder[index];
        const catalog = catalogItem(item.catalogId);
        if (!catalog) {
            continue;
        }
        const dx = worldX - item.transform.position[0];
        const dz = worldZ - item.transform.position[2];
        const angle = -item.transform.rotation[1];
        const localX = dx * Math.cos(angle) - dz * Math.sin(angle);
        const localZ = dx * Math.sin(angle) + dz * Math.cos(angle);
        const halfWidth = (catalog.dimensions.width * item.transform.scale[0]) / 2;
        const halfDepth = (catalog.dimensions.depth * item.transform.scale[2]) / 2;
        if (Math.abs(localX) <= halfWidth && Math.abs(localZ) <= halfDepth) {
            return item;
        }
    }
    return null;
}

/** Rugs lie under the furniture, so they are drawn first. */
export function drawOrderOf(items: InteriorItem[]): InteriorItem[] {
    const rugs = items.filter((item) => catalogItem(item.catalogId)?.category === 'Decoração' && item.catalogId === 'rug');
    const rest = items.filter((item) => !rugs.includes(item));
    return [...rugs, ...rest];
}

export function drawPlan(
    context: CanvasRenderingContext2D,
    canvasWidth: number,
    canvasHeight: number,
    source: DocumentSource,
    options: PlanOptions
): PlanLayout {
    const room = roomOf(source);
    const layout = computePlanLayout(room, canvasWidth, canvasHeight);

    context.clearRect(0, 0, canvasWidth, canvasHeight);
    context.fillStyle = '#1b1b20';
    context.fillRect(0, 0, canvasWidth, canvasHeight);

    const floorLeft = layout.offsetX;
    const floorTop = layout.offsetY;
    const floorWidth = room.width * layout.scale;
    const floorHeight = room.depth * layout.scale;

    // Floor.
    context.fillStyle = room.floorColor;
    context.fillRect(floorLeft, floorTop, floorWidth, floorHeight);

    // 1 m grid, subtle.
    context.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    context.lineWidth = 1;
    for (let x = 1; x < room.width; x++) {
        const px = floorLeft + x * layout.scale;
        context.beginPath();
        context.moveTo(px, floorTop);
        context.lineTo(px, floorTop + floorHeight);
        context.stroke();
    }
    for (let z = 1; z < room.depth; z++) {
        const py = floorTop + z * layout.scale;
        context.beginPath();
        context.moveTo(floorLeft, py);
        context.lineTo(floorLeft + floorWidth, py);
        context.stroke();
    }

    // Walls around the floor perimeter.
    context.strokeStyle = room.wallColor;
    context.lineWidth = WALL_PX;
    context.strokeRect(floorLeft - WALL_PX / 2, floorTop - WALL_PX / 2, floorWidth + WALL_PX, floorHeight + WALL_PX);
    context.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    context.lineWidth = 1;
    context.strokeRect(floorLeft, floorTop, floorWidth, floorHeight);

    const items = drawOrderOf(itemsOf(source));
    const remoteByItem = new Map<string, PeerPresence[]>();
    for (const peer of options.peers) {
        if (peer.selectedItemId) {
            const list = remoteByItem.get(peer.selectedItemId) ?? [];
            list.push(peer);
            remoteByItem.set(peer.selectedItemId, list);
        }
    }

    // Furniture that crosses a wall must not paint over the room dimensions text above
    // the floor plan; clip item shapes (and peer labels) to the room footprint.
    context.save();
    context.beginPath();
    context.rect(floorLeft, floorTop, floorWidth, floorHeight);
    context.clip();

    for (const item of items) {
        const draft = options.draft?.itemId === item.id ? options.draft.position : undefined;
        const rect = itemRect(item, layout, draft);
        const catalog = catalogItem(item.catalogId);

        context.save();
        context.translate(rect.centerX, rect.centerY);
        context.rotate(-item.transform.rotation[1]);

        context.fillStyle = item.finish.color;
        context.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        context.lineWidth = 1.5;
        context.fillRect(-rect.width / 2, -rect.height / 2, rect.width, rect.height);
        context.strokeRect(-rect.width / 2, -rect.height / 2, rect.width, rect.height);

        if (catalog && rect.width > 44 && rect.height > 22) {
            context.fillStyle = 'rgba(255, 255, 255, 0.85)';
            context.font = '11px Inter, system-ui, sans-serif';
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.fillText(catalog.name, 0, 0);
        }

        if (options.selectedItemId === item.id) {
            context.strokeStyle = '#ffd166';
            context.lineWidth = 3;
            context.strokeRect(-rect.width / 2 - 3, -rect.height / 2 - 3, rect.width + 6, rect.height + 6);
        }

        const remote = remoteByItem.get(item.id) ?? [];
        remote.forEach((peer, index) => {
            context.strokeStyle = peerColor(peer.siteId);
            context.lineWidth = 2.5;
            const grow = 6 + index * 4;
            context.strokeRect(-rect.width / 2 - grow, -rect.height / 2 - grow, rect.width + grow * 2, rect.height + grow * 2);
        });

        context.restore();

        if (remote.length > 0) {
            context.font = '11px Inter, system-ui, sans-serif';
            context.textAlign = 'left';
            context.textBaseline = 'bottom';
            remote.forEach((peer, index) => {
                const label = peer.nickname;
                const textWidth = context.measureText(label).width;
                const labelX = Math.min(floorLeft + floorWidth - textWidth - 4,
                    Math.max(floorLeft + 4, rect.centerX - rect.width / 2));
                const labelY = Math.max(floorTop + 16 + index * 14,
                    rect.centerY - rect.height / 2 - 8 - index * 14);
                context.fillStyle = peerColor(peer.siteId);
                context.fillRect(labelX - 3, labelY - 12, textWidth + 6, 14);
                context.fillStyle = '#111118';
                context.fillText(label, labelX, labelY);
            });
        }
    }

    context.restore();

    // Room dimensions.
    context.fillStyle = 'rgba(255, 255, 255, 0.65)';
    context.font = '12px Inter, system-ui, sans-serif';
    context.textAlign = 'left';
    context.textBaseline = 'top';
    context.fillText(
        `${room.width.toFixed(1)} m × ${room.depth.toFixed(1)} m · pé-direito ${room.height.toFixed(2)} m`,
        floorLeft,
        Math.max(4, floorTop - 18)
    );

    return layout;
}
