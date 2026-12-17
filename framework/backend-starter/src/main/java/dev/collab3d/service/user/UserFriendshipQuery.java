package dev.collab3d.service.user;

import dev.collab3d.repository.UserRepository;
import dev.collab3d.spi.FriendshipQuery;
import lombok.RequiredArgsConstructor;

/**
 * Default {@link FriendshipQuery} on top of the persisted friendship relation. The service
 * layer owns the repository access; the SPI (and its default policies) only sees the port.
 *
 * <p>Registered by {@code Collab3dAutoConfiguration} with {@code @ConditionalOnMissingBean},
 * so an application can replace it with its own bean.
 */
@RequiredArgsConstructor
public class UserFriendshipQuery implements FriendshipQuery {

    private final UserRepository userRepository;

    @Override
    public boolean areFriends(long ownerId, long friendId) {
        return userRepository.areFriends(ownerId, friendId);
    }
}
