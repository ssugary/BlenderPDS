/**
 * Static catalogue of furniture and finishes for the interior-design app.
 *
 * Pure TypeScript on purpose: no React and no three.js, so the same module serves the
 * 3D projector, the 2D plan, the properties panel and the operation validation (and the
 * server validators accept the same ids).
 */

export interface Dimensions {
    /** Width along the room's x axis, in metres. */
    width: number;
    /** Depth along the room's z axis, in metres. */
    depth: number;
    /** Height along y, in metres. */
    height: number;
}

export interface CatalogItem {
    id: string;
    name: string;
    category: string;
    dimensions: Dimensions;
    defaultColor: string;
}

export interface FinishMaterial {
    id: string;
    name: string;
    suggestedColor: string;
}

export const CATALOG: readonly CatalogItem[] = [
    { id: 'sofa', name: 'Sofá', category: 'Assentos', dimensions: { width: 2.1, depth: 0.9, height: 0.85 }, defaultColor: '#8c7b6b' },
    { id: 'armchair', name: 'Poltrona', category: 'Assentos', dimensions: { width: 0.85, depth: 0.85, height: 0.9 }, defaultColor: '#a67c52' },
    { id: 'chair', name: 'Cadeira', category: 'Assentos', dimensions: { width: 0.45, depth: 0.45, height: 0.9 }, defaultColor: '#6b705c' },
    { id: 'coffee_table', name: 'Mesa de centro', category: 'Mesas', dimensions: { width: 1.1, depth: 0.6, height: 0.4 }, defaultColor: '#b08968' },
    { id: 'dining_table', name: 'Mesa de jantar', category: 'Mesas', dimensions: { width: 1.8, depth: 0.9, height: 0.75 }, defaultColor: '#a9744f' },
    { id: 'bookshelf', name: 'Estante', category: 'Armazenamento', dimensions: { width: 1.0, depth: 0.35, height: 1.8 }, defaultColor: '#8d6e63' },
    { id: 'wardrobe', name: 'Armário', category: 'Armazenamento', dimensions: { width: 1.2, depth: 0.6, height: 2.0 }, defaultColor: '#a1887f' },
    { id: 'bed', name: 'Cama', category: 'Quarto', dimensions: { width: 1.6, depth: 2.0, height: 0.95 }, defaultColor: '#b8a9c9' },
    { id: 'rug', name: 'Tapete', category: 'Decoração', dimensions: { width: 2.0, depth: 1.4, height: 0.03 }, defaultColor: '#b5838d' },
    { id: 'lamp', name: 'Luminária', category: 'Iluminação', dimensions: { width: 0.4, depth: 0.4, height: 1.6 }, defaultColor: '#f4d35e' },
    { id: 'plant', name: 'Planta', category: 'Decoração', dimensions: { width: 0.5, depth: 0.5, height: 1.1 }, defaultColor: '#588157' },
    { id: 'tv', name: 'TV', category: 'Eletrônicos', dimensions: { width: 1.3, depth: 0.25, height: 0.75 }, defaultColor: '#2b2d42' }
];

export const MATERIALS: readonly FinishMaterial[] = [
    { id: 'light_wood', name: 'Madeira clara', suggestedColor: '#d4a373' },
    { id: 'dark_wood', name: 'Madeira escura', suggestedColor: '#6f4e37' },
    { id: 'fabric', name: 'Tecido', suggestedColor: '#8d99ae' },
    { id: 'metal', name: 'Metal', suggestedColor: '#adb5bd' },
    { id: 'glass', name: 'Vidro', suggestedColor: '#a8dadc' },
    { id: 'lacquer', name: 'Laca', suggestedColor: '#e63946' }
];

const ITEMS_BY_ID = new Map(CATALOG.map((item) => [item.id, item]));
const MATERIALS_BY_ID = new Map(MATERIALS.map((material) => [material.id, material]));

export const CATALOG_IDS: readonly string[] = CATALOG.map((item) => item.id);
export const MATERIAL_IDS: readonly string[] = MATERIALS.map((material) => material.id);

export function catalogItem(id: string): CatalogItem | undefined {
    return ITEMS_BY_ID.get(id);
}

export function finishMaterial(id: string): FinishMaterial | undefined {
    return MATERIALS_BY_ID.get(id);
}

export function hasCatalogItem(id: string): boolean {
    return ITEMS_BY_ID.has(id);
}

export function hasMaterial(id: string): boolean {
    return MATERIALS_BY_ID.has(id);
}

export const DEFAULT_MATERIAL_ID = 'fabric';
