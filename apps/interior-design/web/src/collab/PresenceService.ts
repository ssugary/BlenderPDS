import { PresenceChannel, Transport } from '@collab3d/core';

export interface SelectionState {
    selectedItemId: string | null;
}

export interface PeerPresence {
    siteId: string;
    /** Nickname derived from the siteId prefix (the app builds siteIds as `nickname~random`). */
    nickname: string;
    selectedItemId: string | null;
}

const MAX_ID_LENGTH = 100;

/** Site ids are `${sanitizedNickname}~${random}` so the presence list can show who is who. */
export function nicknameFromSiteId(siteId: string): string {
    const index = siteId.indexOf('~');
    return index > 0 ? siteId.slice(0, index) : siteId;
}

/**
 * Ephemeral selection state shared through the framework's PresenceChannel. It never
 * enters the operation log; a disconnect clears the remote entries and leaving the
 * editor publishes `{selectedItemId: null}` first.
 *
 * The presence payload is exactly `{selectedItemId: string | null}`, as the app domain
 * asks; the server relay passes the frame through untouched.
 */
export class PresenceService {
    private readonly channel: PresenceChannel<SelectionState>;
    private readonly changeListeners: Array<() => void> = [];
    private readonly heartbeat: ReturnType<typeof setInterval>;

    public constructor(siteId: string, transport: Transport) {
        this.channel = new PresenceChannel<SelectionState>({
            siteId,
            transport,
            messageType: 'presence',
            throttleMs: 0,
            // A peer that stops sending (abrupt tab close) disappears after 15 s; the
            // heartbeat below keeps live peers fresh.
            ttlMs: 15_000,
            encode: (state) => ({ selectedItemId: state.selectedItemId }),
            decode: (payload) => {
                const selected = (payload as { selectedItemId?: unknown }).selectedItemId;
                if (selected === null) {
                    return { selectedItemId: null };
                }
                if (typeof selected !== 'string' || selected.length === 0 || selected.length > MAX_ID_LENGTH) {
                    return null;
                }
                return { selectedItemId: selected };
            }
        });

        this.channel.onChange(() => {
            for (const listener of [...this.changeListeners]) {
                listener();
            }
        });

        // Only a real selection is announced; a participant who never selected anything is
        // shown by the server roster. The heartbeat keeps a selected item fresh.
        this.heartbeat = setInterval(() => {
            const selected = this.selectedItemId;
            if (selected !== null) {
                this.channel.publish({ selectedItemId: selected });
            }
        }, 4_000);
        (this.heartbeat as unknown as { unref?: () => void }).unref?.();
    }

    /** Publishes what this user has selected (or null when nothing is selected). */
    public select(itemId: string | null): void {
        if (this.selectedItemId === itemId) {
            return;
        }
        this.channel.publish({ selectedItemId: itemId });
    }

    public release(): void {
        this.select(null);
    }

    public get selectedItemId(): string | null {
        return this.channel.state?.selectedItemId ?? null;
    }

    public peers(): PeerPresence[] {
        return this.channel.peers().map((peer) => ({
            siteId: peer.siteId,
            nickname: nicknameFromSiteId(peer.siteId),
            selectedItemId: peer.state.selectedItemId
        }));
    }

    public onChange(callback: () => void): () => void {
        this.changeListeners.push(callback);
        return () => {
            const index = this.changeListeners.indexOf(callback);
            if (index >= 0) {
                this.changeListeners.splice(index, 1);
            }
        };
    }

    /** Tells the room nothing is selected anymore, then detaches from the transport. */
    public stop(): void {
        clearInterval(this.heartbeat);
        this.channel.publish({ selectedItemId: null });
        this.channel.stop();
    }
}
