import { InteriorItem } from '../collab/interiorState';
import { RoomState, Vec3 } from '../collab/Operation';
import { Tool } from './Tool';

export interface MoveResult {
    itemId: string;
    before: Vec3;
    after: Vec3;
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, value));
}

function round(value: number): number {
    return Math.round(value * 1000) / 1000;
}

/**
 * Drag-to-move on the 2D plan. The drag only previews a position locally; the
 * controller commits one set_transform when the pointer is released, so one drag is one
 * operation and one undo step.
 */
export class PlanMoveTool implements Tool {
    public readonly name = 'plan-move';
    private drag: { itemId: string; before: Vec3; offsetX: number; offsetZ: number; current: Vec3 } | null = null;

    public begin(item: InteriorItem, worldX: number, worldZ: number): void {
        const position = item.transform.position;
        this.drag = {
            itemId: item.id,
            before: [position[0], position[1], position[2]],
            offsetX: position[0] - worldX,
            offsetZ: position[2] - worldZ,
            current: [position[0], position[1], position[2]]
        };
    }

    public move(worldX: number, worldZ: number, room: RoomState): Vec3 | null {
        if (!this.drag) {
            return null;
        }
        const x = clamp(worldX + this.drag.offsetX, -room.width / 2, room.width / 2);
        const z = clamp(worldZ + this.drag.offsetZ, -room.depth / 2, room.depth / 2);
        this.drag.current = [round(x), this.drag.before[1], round(z)];
        return this.drag.current;
    }

    public end(): MoveResult | null {
        const drag = this.drag;
        this.drag = null;
        if (!drag) {
            return null;
        }
        return { itemId: drag.itemId, before: drag.before, after: drag.current };
    }

    public cancel(): void {
        this.drag = null;
    }

    public get activeItemId(): string | null {
        return this.drag?.itemId ?? null;
    }

    public get previewPosition(): Vec3 | null {
        return this.drag?.current ?? null;
    }
}
