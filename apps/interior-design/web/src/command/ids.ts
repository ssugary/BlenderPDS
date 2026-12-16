import { Finish, Transform } from '../collab/Operation';

/** Safe item id: `[a-z0-9_-]+`, unique enough for a room. */
export function newItemId(): string {
    const bytes = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
    } else {
        for (let index = 0; index < bytes.length; index++) {
            bytes[index] = Math.floor(Math.random() * 256);
        }
    }
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `item-${hex}`;
}

export function cloneTransform(transform: Transform): Transform {
    return {
        position: [transform.position[0], transform.position[1], transform.position[2]],
        rotation: [transform.rotation[0], transform.rotation[1], transform.rotation[2]],
        scale: [transform.scale[0], transform.scale[1], transform.scale[2]]
    };
}

export function cloneFinish(finish: Finish): Finish {
    return { color: finish.color, materialId: finish.materialId };
}
