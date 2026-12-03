package dev.collab3d.spi;

/**
 * The entry rule of a room when the application does not declare its own
 * {@link SessionJoinPolicy} (HS5).
 *
 * <p>It is bound from {@code collab3d.session.join.mode}, so "who may enter" becomes a
 * line in a properties file instead of a bean: a shared editor wants friendship, a match
 * wants a code, a demo wants open doors, a closed test wants an allow-list.
 *
 * <p>Capacity is not here on purpose — it is {@link SessionCapacityPolicy}, a separate
 * decision, and an app can change one without the other.
 */
public enum JoinMode {

    /** Host, or a friend of the host: the pre-refactor rule and the default. */
    FRIEND,

    /**
     * Host, or anybody holding the room's short code. The code itself is checked by the
     * service (a wrong code is wrong in every mode); the policy only decides whether
     * proof is required.
     */
    CODE,

    /** Any authenticated user the other policies let in. */
    OPEN,

    /** Host, or a user listed in {@code collab3d.session.join.allowed-user-ids}. */
    ALLOWLIST
}
