import * as THREE from 'three';
import { SceneHost } from '@collab3d/core';
import { GameState, Move } from '../chess/types';

const TILE = 1;
const TILE_HEIGHT = 0.12;
const SURFACE = TILE_HEIGHT;
const LIGHT_SQUARE = 0xe6ddc8;
const DARK_SQUARE = 0x6b7f5e;
const WHITE_PIECE = 0xf4f1ea;
const BLACK_PIECE = 0x24242a;
const SELECTED = 0x3f8cff;
const TARGET = 0x5cc46a;
const LAST_MOVE = 0xe8a33a;

const file = (square: number): number => square % 8;
const rank = (square: number): number => Math.floor(square / 8);
const xOf = (square: number): number => file(square) - 3.5;
const zOf = (square: number): number => 3.5 - rank(square);

/**
 * Draws the match. It is the only writer of shared content in this app, the same rule the
 * editor's projector follows: React passes state in, the projector touches three.js.
 *
 * Pieces are primitives (cylinder base plus one body per type) — no assets, no loader, so
 * the first render never waits on the network.
 */
export class BoardProjector
{
    private readonly scene: THREE.Scene;
    private readonly camera: THREE.PerspectiveCamera;
    private readonly raycaster = new THREE.Raycaster();
    private readonly tiles: THREE.Mesh[] = [];
    private readonly pieces = new THREE.Group();
    private readonly marks = new THREE.Group();
    private readonly disposables: Array<THREE.BufferGeometry | THREE.Material> = [];

    public constructor(host: SceneHost)
    {
        this.scene = host.sceneManager.getNativeScene();
        this.camera = host.cameraManager.camera;

        // A board reads best from above and slightly behind white's side.
        this.camera.position.set(0, 8.5, 8);
        this.camera.lookAt(0, 0, 0);

        this.buildTiles();
        this.scene.add(this.pieces, this.marks);
    }

    /** Redraws pieces plus the selection / legal-target / last-move marks. */
    public render(game: GameState, selected: number | null, targets: number[]): void
    {
        this.clear(this.pieces);
        this.clear(this.marks);

        for (let square = 0; square < 64; square++)
        {
            const piece = game.squares[square];
            if (piece === '')
                continue;

            const mesh = this.pieceFor(piece);
            mesh.position.set(xOf(square), SURFACE, zOf(square));
            this.pieces.add(mesh);
        }

        if (game.lastMove)
            this.markLastMove(game.lastMove);

        if (selected !== null)
            this.markTile(selected, SELECTED);

        for (const target of targets)
            this.markTile(target, TARGET);
    }

    /** Board square under a normalised device coordinate, or null when the ray misses. */
    public pick(ndc: { x: number; y: number }): number | null
    {
        this.raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), this.camera);
        const hit = this.raycaster.intersectObjects(this.tiles, false)[0];
        return hit ? (hit.object.userData.square as number) : null;
    }

    public dispose(): void
    {
        this.scene.remove(this.pieces, this.marks);
        for (const tile of this.tiles)
            this.scene.remove(tile);

        this.clear(this.pieces);
        this.clear(this.marks);
        for (const resource of this.disposables)
            resource.dispose();
        this.disposables.length = 0;
    }

    // ---------------- board ----------------

    private buildTiles(): void
    {
        const geometry = new THREE.BoxGeometry(TILE, TILE_HEIGHT, TILE);
        const light = new THREE.MeshLambertMaterial({ color: LIGHT_SQUARE });
        const dark = new THREE.MeshLambertMaterial({ color: DARK_SQUARE });
        this.disposables.push(geometry, light, dark);

        for (let square = 0; square < 64; square++)
        {
            const isDark = (file(square) + rank(square)) % 2 === 0;
            const tile = new THREE.Mesh(geometry, isDark ? dark : light);
            tile.position.set(xOf(square), TILE_HEIGHT / 2, zOf(square));
            tile.userData.square = square;
            this.tiles.push(tile);
            this.scene.add(tile);
        }
    }

    private markTile(square: number, color: number): void
    {
        const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 });
        const geometry = new THREE.BoxGeometry(TILE * 0.96, 0.02, TILE * 0.96);

        // Marks live and die with `clear(this.marks)` on the next render; only the board's
        // shared geometry is tracked in `disposables`, which `dispose()` releases once.
        const mark = new THREE.Mesh(geometry, material);
        mark.position.set(xOf(square), SURFACE + 0.02, zOf(square));
        this.marks.add(mark);
    }

    private markLastMove(move: Move): void
    {
        for (const square of [move.from, move.to])
            this.markTile(square, LAST_MOVE);
    }

    // ---------------- pieces ----------------

    private pieceFor(piece: string): THREE.Object3D
    {
        const group = new THREE.Group();
        const white = piece[0] === 'w';
        const material = new THREE.MeshLambertMaterial({ color: white ? WHITE_PIECE : BLACK_PIECE });

        group.add(this.mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.14, 20), material, 0.07));

        switch (piece[1])
        {
            case 'P':
                group.add(this.mesh(new THREE.ConeGeometry(0.2, 0.44, 16), material, 0.34));
                break;
            case 'R':
                group.add(this.mesh(new THREE.BoxGeometry(0.4, 0.44, 0.4), material, 0.35));
                group.add(this.mesh(new THREE.BoxGeometry(0.46, 0.1, 0.46), material, 0.6));
                break;
            case 'N':
                group.add(this.mesh(new THREE.BoxGeometry(0.34, 0.42, 0.46), material, 0.34));
                group.add(this.mesh(new THREE.BoxGeometry(0.24, 0.26, 0.2), material, 0.62));
                break;
            case 'B':
                group.add(this.mesh(new THREE.ConeGeometry(0.24, 0.52, 16), material, 0.38));
                group.add(this.mesh(new THREE.SphereGeometry(0.09, 12, 10), material, 0.68));
                break;
            case 'Q':
                group.add(this.mesh(new THREE.ConeGeometry(0.26, 0.46, 18), material, 0.36));
                group.add(this.mesh(new THREE.SphereGeometry(0.16, 16, 12), material, 0.66));
                break;
            default:
                group.add(this.mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.36, 16), material, 0.32));
                group.add(this.mesh(new THREE.BoxGeometry(0.34, 0.16, 0.34), material, 0.56));
                break;
        }

        return group;
    }

    private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, y: number): THREE.Mesh
    {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.y = y;
        return mesh;
    }

    private clear(group: THREE.Group): void
    {
        for (const child of [...group.children])
        {
            group.remove(child);
            const mesh = child as THREE.Mesh;
            mesh.geometry?.dispose();
            const material = mesh.material;
            if (Array.isArray(material))
                material.forEach((entry) => entry.dispose());
            else
                material?.dispose();
        }
    }
}
