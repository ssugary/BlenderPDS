import * as THREE from 'three';
import { Projector, SceneManager } from '@collab3d/core';
import { catalogItem, Dimensions } from '../catalog/catalog';
import { Change } from '../kinds';
import { PeerPresence } from './PresenceService';
import { peerColor as planPeerColor } from './PlanProjector';
import { ReplicaSession } from './ReplicaSession';
import { InteriorItem, itemsOf, roomOf } from './interiorState';
import { RoomState } from './Operation';

const WALL_THICKNESS = 0.08;
const FLOOR_THICKNESS = 0.06;
const LOCAL_SELECTION_COLOR = 0xffd166;

interface MaterialLook {
    roughness: number;
    metalness: number;
    opacity: number;
}

const MATERIAL_LOOK = new Map<string, MaterialLook>([
    ['light_wood', { roughness: 0.78, metalness: 0, opacity: 1 }],
    ['dark_wood', { roughness: 0.72, metalness: 0, opacity: 1 }],
    ['fabric', { roughness: 0.95, metalness: 0, opacity: 1 }],
    ['metal', { roughness: 0.35, metalness: 0.8, opacity: 1 }],
    ['glass', { roughness: 0.12, metalness: 0.1, opacity: 0.5 }],
    ['lacquer', { roughness: 0.25, metalness: 0.05, opacity: 1 }]
]);

const DEFAULT_LOOK: MaterialLook = { roughness: 0.8, metalness: 0, opacity: 1 };

function materialFor(color: string, materialId: string): THREE.MeshStandardMaterial {
    const look = MATERIAL_LOOK.get(materialId) ?? DEFAULT_LOOK;
    return new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: look.roughness,
        metalness: look.metalness,
        transparent: look.opacity < 1,
        opacity: look.opacity
    });
}

function addBox(
    group: THREE.Group,
    width: number,
    height: number,
    depth: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material
): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
}

function addCylinder(
    group: THREE.Group,
    radiusTop: number,
    radiusBottom: number,
    height: number,
    segments: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material
): void {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
}

type FurnitureBuilder = (dimensions: Dimensions, material: THREE.Material, accent: THREE.Material) => THREE.Group;

/** Primitive builders for each catalogue piece. No external models or textures. */
const FURNITURE_BUILDERS = new Map<string, FurnitureBuilder>([
    ['sofa', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.45, d, 0, h * 0.225, 0, material);
        addBox(group, w, h * 0.55, d * 0.2, 0, h * 0.72, -d / 2 + d * 0.1, material);
        addBox(group, w * 0.08, h * 0.6, d * 0.9, -w / 2 + w * 0.04, h * 0.4, 0, material);
        addBox(group, w * 0.08, h * 0.6, d * 0.9, w / 2 - w * 0.04, h * 0.4, 0, material);
        return group;
    }],
    ['armchair', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w * 0.8, h * 0.45, d * 0.8, 0, h * 0.25, 0, material);
        addBox(group, w * 0.8, h * 0.55, d * 0.18, 0, h * 0.72, -d * 0.32, material);
        addBox(group, w * 0.1, h * 0.5, d * 0.8, -w * 0.4, h * 0.45, 0, material);
        addBox(group, w * 0.1, h * 0.5, d * 0.8, w * 0.4, h * 0.45, 0, material);
        return group;
    }],
    ['chair', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.1, d, 0, h * 0.45, 0, material);
        addBox(group, w, h * 0.45, d * 0.1, 0, h * 0.75, -d / 2, material);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                addBox(group, w * 0.08, h * 0.45, d * 0.08, sx * (w / 2 - w * 0.05), h * 0.225, sz * (d / 2 - d * 0.05), material);
            }
        }
        return group;
    }],
    ['coffee_table', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.12, d, 0, h * 0.94, 0, material);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                addBox(group, w * 0.06, h * 0.9, d * 0.06, sx * (w / 2 - w * 0.07), h * 0.45, sz * (d / 2 - d * 0.07), material);
            }
        }
        return group;
    }],
    ['dining_table', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.1, d, 0, h * 0.95, 0, material);
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                addBox(group, w * 0.05, h * 0.9, d * 0.08, sx * (w / 2 - w * 0.07), h * 0.45, sz * (d / 2 - d * 0.08), material);
            }
        }
        return group;
    }],
    ['bookshelf', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h, d, 0, h / 2, 0, material);
        for (let level = 1; level <= 4; level++) {
            addBox(group, w * 0.92, h * 0.025, d * 0.96, 0, (h / 5) * level, d * 0.03, material);
        }
        return group;
    }],
    ['wardrobe', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h, d * 0.95, 0, h / 2, 0, material);
        addBox(group, w * 0.45, h * 0.9, d * 0.04, -w * 0.235, h * 0.5, d * 0.48, material);
        addBox(group, w * 0.45, h * 0.9, d * 0.04, w * 0.235, h * 0.5, d * 0.48, material);
        addBox(group, w * 0.025, h * 0.12, d * 0.05, -w * 0.06, h * 0.5, d * 0.52, material);
        addBox(group, w * 0.025, h * 0.12, d * 0.05, w * 0.06, h * 0.5, d * 0.52, material);
        return group;
    }],
    ['bed', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.35, d, 0, h * 0.175, 0, material);
        addBox(group, w * 0.94, h * 0.35, d * 0.94, 0, h * 0.5, 0, material);
        addBox(group, w, h * 0.9, d * 0.08, 0, h * 0.55, -d / 2 + d * 0.04, material);
        addBox(group, w * 0.5, h * 0.12, d * 0.25, 0, h * 0.75, -d / 2 + d * 0.22, material);
        return group;
    }],
    ['rug', ({ width: w, depth: d, height: h }, material) => {
        const group = new THREE.Group();
        const thickness = Math.max(h, 0.02);
        addBox(group, w, thickness, d, 0, thickness / 2, 0, material);
        return group;
    }],
    ['lamp', ({ width: w, depth: _d, height: h }, material, accent) => {
        const group = new THREE.Group();
        addCylinder(group, w * 0.35, w * 0.4, h * 0.04, 16, 0, h * 0.02, 0, material);
        addCylinder(group, w * 0.06, w * 0.06, h * 0.75, 12, 0, h * 0.42, 0, material);
        addCylinder(group, w * 0.22, w * 0.45, h * 0.22, 16, 0, h * 0.86, 0, accent);
        return group;
    }],
    ['plant', ({ width: w, depth: _d, height: h }, material) => {
        const group = new THREE.Group();
        addCylinder(group, w * 0.35, w * 0.28, h * 0.25, 16, 0, h * 0.125, 0, material);
        const leaves = new THREE.Mesh(new THREE.ConeGeometry(w * 0.48, h * 0.6, 12), material);
        leaves.position.set(0, h * 0.62, 0);
        group.add(leaves);
        const top = new THREE.Mesh(new THREE.SphereGeometry(w * 0.28, 12, 10), material);
        top.position.set(0, h * 0.9, 0);
        group.add(top);
        return group;
    }],
    ['tv', ({ width: w, depth: d, height: h }, material, accent) => {
        const group = new THREE.Group();
        addBox(group, w, h * 0.15, d, 0, h * 0.075, 0, material);
        addBox(group, w * 0.92, h * 0.7, d * 0.3, 0, h * 0.55, 0, accent);
        return group;
    }]
]);

/**
 * The only writer of shared content in the 3D scene. It rebuilds the room and furniture
 * from the DocumentState facade on every change (rooms are small; correctness first) and
 * keeps a box around the local selection and each remote selection.
 */
export class SceneProjector implements Projector<Change> {
    private readonly scene: THREE.Scene;
    private readonly content = new THREE.Group();
    private readonly itemGroups = new Map<string, THREE.Group>();
    private readonly highlightBoxes = new Map<string, THREE.BoxHelper>();
    private readonly unsubscribe: () => void;
    private localSelection: string | null = null;
    private remoteSelections: readonly PeerPresence[] = [];

    public constructor(
        private readonly replica: ReplicaSession,
        sceneManager: SceneManager
    ) {
        this.scene = sceneManager.getNativeScene();
        this.scene.add(this.content);
        this.unsubscribe = this.replica.onChange(() => this.sync());
        this.sync();
    }

    /** Projector contract: a change means "redraw from the document state". */
    public apply(_changes: readonly Change[]): void {
        this.sync();
    }

    public setSelection(itemId: string | null, peers: readonly PeerPresence[]): void {
        this.localSelection = itemId;
        this.remoteSelections = peers.map((peer) => ({ ...peer }));
        this.refreshHighlights();
    }

    public updateHighlights(): void {
        for (const box of this.highlightBoxes.values()) {
            if (box.visible) {
                box.update();
            }
        }
    }

    /** Raycast in normalised device coordinates; returns the item id under the pointer. */
    public pick(ndc: { x: number; y: number }, camera: THREE.Camera): string | null {
        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
        const hits = raycaster.intersectObjects(this.content.children, true);
        for (const hit of hits) {
            const id = this.itemIdFor(hit.object);
            if (id) {
                return id;
            }
        }
        return null;
    }

    public meshFor(itemId: string): THREE.Group | null {
        return this.itemGroups.get(itemId) ?? null;
    }

    public dispose(): void {
        this.unsubscribe();
        for (const box of this.highlightBoxes.values()) {
            this.scene.remove(box);
            box.dispose();
        }
        this.highlightBoxes.clear();
        this.clearContent();
        this.scene.remove(this.content);
    }

    private sync(): void {
        this.clearContent();
        this.buildRoom(roomOf(this.replica.state));
        for (const item of itemsOf(this.replica.state)) {
            this.addItem(item);
        }
        this.refreshHighlights();
    }

    private buildRoom(room: RoomState): void {
        const floor = new THREE.Mesh(
            new THREE.BoxGeometry(room.width, FLOOR_THICKNESS, room.depth),
            materialFor(room.floorColor, room.floorMaterialId)
        );
        floor.position.set(0, -FLOOR_THICKNESS / 2, 0);
        this.content.add(floor);

        const wallMaterial = new THREE.MeshStandardMaterial({
            color: new THREE.Color(room.wallColor),
            roughness: 0.92,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const t = WALL_THICKNESS;
        const h = room.height;
        const walls: Array<[number, number, number, number, number, number]> = [
            [room.width, h, t, 0, h / 2, -room.depth / 2],
            [room.width, h, t, 0, h / 2, room.depth / 2],
            [t, h, room.depth, -room.width / 2, h / 2, 0],
            [t, h, room.depth, room.width / 2, h / 2, 0]
        ];
        for (const [width, height, depth, x, y, z] of walls) {
            const wall = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), wallMaterial);
            wall.position.set(x, y, z);
            this.content.add(wall);
        }
    }

    private addItem(item: InteriorItem): void {
        const catalog = catalogItem(item.catalogId);
        if (!catalog) {
            return;
        }

        const material = materialFor(item.finish.color, item.finish.materialId);
        const accent = new THREE.MeshStandardMaterial({ color: 0x15161c, roughness: 0.3, metalness: 0.2 });
        const builder = FURNITURE_BUILDERS.get(item.catalogId);
        const group = builder ? builder(catalog.dimensions, material, accent) : new THREE.Group();

        group.position.set(item.transform.position[0], item.transform.position[1], item.transform.position[2]);
        group.rotation.set(item.transform.rotation[0], item.transform.rotation[1], item.transform.rotation[2]);
        group.scale.set(item.transform.scale[0], item.transform.scale[1], item.transform.scale[2]);
        group.userData.itemId = item.id;
        group.updateMatrixWorld(true);

        this.content.add(group);
        this.itemGroups.set(item.id, group);
    }

    private refreshHighlights(): void {
        for (const [key, box] of this.highlightBoxes) {
            if (key.startsWith('local:') && key === `local:${this.localSelection}`) {
                continue;
            }
            if (key.startsWith('peer:') && this.remoteSelections.some((peer) => key === `peer:${peer.siteId}`)) {
                continue;
            }
            this.scene.remove(box);
            box.dispose();
            this.highlightBoxes.delete(key);
        }

        if (this.localSelection) {
            this.ensureHighlight(`local:${this.localSelection}`, this.localSelection, LOCAL_SELECTION_COLOR);
        }

        for (const peer of this.remoteSelections) {
            if (peer.selectedItemId) {
                const key = `peer:${peer.siteId}`;
                const existing = this.highlightBoxes.get(key);
                if (existing && existing.userData.itemId !== peer.selectedItemId) {
                    this.scene.remove(existing);
                    existing.dispose();
                    this.highlightBoxes.delete(key);
                }
                this.ensureHighlight(key, peer.selectedItemId, new THREE.Color(planPeerColor(peer.siteId)).getHex());
            }
        }
    }

    private ensureHighlight(key: string, itemId: string, color: number): void {
        const group = this.itemGroups.get(itemId);
        if (!group) {
            return;
        }
        let box = this.highlightBoxes.get(key);
        if (!box) {
            box = new THREE.BoxHelper(group, color);
            box.userData.itemId = itemId;
            this.scene.add(box);
            this.highlightBoxes.set(key, box);
        }
        box.setFromObject(group);
        box.visible = true;
    }

    private itemIdFor(object: THREE.Object3D | null): string | null {
        let current: THREE.Object3D | null = object;
        while (current && current !== this.content) {
            const id = current.userData.itemId;
            if (typeof id === 'string') {
                return id;
            }
            current = current.parent;
        }
        return null;
    }

    private clearContent(): void {
        for (const child of [...this.content.children]) {
            this.content.remove(child);
            child.traverse((object) => {
                const mesh = object as THREE.Mesh;
                mesh.geometry?.dispose();
                const material = mesh.material;
                if (Array.isArray(material)) {
                    material.forEach((entry) => entry.dispose());
                } else {
                    material?.dispose();
                }
            });
        }
        this.itemGroups.clear();
    }
}
