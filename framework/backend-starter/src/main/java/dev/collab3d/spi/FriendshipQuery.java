package dev.collab3d.spi;

/**
 * Port the default join policies use to ask whether two users are friends.
 *
 * <p>It lives in the SPI so the policies in {@code spi.defaults} do not depend on the
 * repository layer: the service layer implements the port over the persistence query and
 * the auto-configuration hands the implementation to the policies.
 */
public interface FriendshipQuery {

    /** Whether {@code ownerId} and {@code friendId} are confirmed friends. */
    boolean areFriends(long ownerId, long friendId);
}
