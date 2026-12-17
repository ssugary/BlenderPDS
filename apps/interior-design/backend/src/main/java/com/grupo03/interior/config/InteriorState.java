package com.grupo03.interior.config;

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

/**
 * Reduced state of an interior-design room, rebuilt from the operation log by
 * {@link InteriorReplayConfiguration}.
 *
 * <p>It keeps only what the admission rules need: which items were ever added, their
 * add/remove stamps (the same tombstone comparison the client CRDT applies) and the
 * catalogue id of each item. Room dimensions and item transforms are deliberately not
 * duplicated here — they are pure CRDT fields and no admission rule depends on them.
 */
public final class InteriorState {

    /** Total order of operation ids: lamport first, site id as tiebreak. */
    public record Stamp(long lamport, String siteId) implements Comparable<Stamp> {

        @Override
        public int compareTo(Stamp other) {
            int byLamport = Long.compare(lamport, other.lamport);
            return byLamport != 0 ? byLamport : siteId.compareTo(other.siteId);
        }
    }

    private record Item(Stamp addStamp, Stamp removeStamp, String catalogId) {
    }

    private final Map<String, Item> items = new HashMap<>();

    /** Applies an {@code add_item}: the newest add stamp wins (it also revives). */
    public void addItem(String itemId, String catalogId, Stamp stamp) {
        Item existing = items.get(itemId);
        if (existing == null || stamp.compareTo(existing.addStamp()) > 0) {
            items.put(itemId, new Item(stamp, existing == null ? null : existing.removeStamp(), catalogId));
        }
    }

    /** Applies a {@code remove_item}: the newest remove stamp wins (tombstone). */
    public void removeItem(String itemId, Stamp stamp) {
        Item existing = items.get(itemId);
        if (existing == null) {
            return;
        }
        if (existing.removeStamp() == null || stamp.compareTo(existing.removeStamp()) > 0) {
            items.put(itemId, new Item(existing.addStamp(), stamp, existing.catalogId()));
        }
    }

    public boolean hasItem(String itemId) {
        return itemId != null && items.containsKey(itemId);
    }

    /** Whether the item exists and its highest add beats its highest remove. */
    public boolean isPresent(String itemId) {
        Item item = itemId == null ? null : items.get(itemId);
        if (item == null) {
            return false;
        }
        return item.removeStamp() == null || item.removeStamp().compareTo(item.addStamp()) <= 0;
    }

    public String catalogOf(String itemId) {
        Item item = itemId == null ? null : items.get(itemId);
        return item == null ? null : item.catalogId();
    }

    public Set<String> ids() {
        return Set.copyOf(items.keySet());
    }
}
