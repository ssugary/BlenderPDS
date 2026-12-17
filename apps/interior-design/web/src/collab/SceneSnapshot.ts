import { DocumentSnapshot, VersionVector } from '@collab3d/core';
import { ReplicaSession } from './ReplicaSession';

/**
 * Snapshot envelope for the interior-design app.
 *
 * The backend stores the envelope without interpreting the CRDT; the only things it
 * checks are the shape, the max size, the monotonic baseSeq, the appType and the
 * SHA-256 checksum of the canonical state (object keys sorted, arrays in order).
 * The state is the full DocumentSnapshot (stamps and tombstones included) plus our
 * `baseSeq` field; DocumentState.restore ignores unknown top-level fields.
 */
export const INTERIOR_APP_TYPE = 'interior';

export interface InteriorSnapshotState extends DocumentSnapshot {
    baseSeq: number;
}

export interface InteriorSnapshotEnvelope {
    schemaVersion: number;
    appType: string;
    baseSeq: number;
    versionVector: VersionVector;
    state: InteriorSnapshotState;
    checksum: string;
}

function canonicalValue(value: unknown): string {
    if (value === null || value === undefined) {
        return 'null';
    }
    if (Array.isArray(value)) {
        return `[${value.map(canonicalValue).join(',')}]`;
    }
    if (typeof value === 'object') {
        const entries = Object.entries(value as Record<string, unknown>)
            .filter(([, entry]) => entry !== undefined)
            .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
        return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalValue(entry)}`).join(',')}}`;
    }
    return JSON.stringify(value);
}

export function canonicalJson(value: unknown): string {
    return canonicalValue(value);
}

export async function sha256Hex(text: string): Promise<string> {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function checksumOfState(state: unknown): Promise<string> {
    return sha256Hex(canonicalJson(state));
}

export function hasSnapshotContent(replica: ReplicaSession): boolean {
    for (const _record of replica.state.all()) {
        return true;
    }
    return false;
}

/** Builds the full envelope: appType, canonical checksum, version vector and baseSeq. */
export async function buildSnapshotEnvelope(replica: ReplicaSession): Promise<InteriorSnapshotEnvelope> {
    const document = replica.toSnapshot();
    const baseSeq = replica.highestSeq;
    const state: InteriorSnapshotState = {
        schemaVersion: document.schemaVersion,
        records: document.records,
        baseSeq
    };
    const versionVector = replica.log.versionVector();
    const checksum = await checksumOfState(state);

    return {
        schemaVersion: 1,
        appType: INTERIOR_APP_TYPE,
        baseSeq,
        versionVector,
        state,
        checksum
    };
}
