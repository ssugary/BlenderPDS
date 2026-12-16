package dev.collab3d.service.user;

import dev.collab3d.repository.UserRepository;
import dev.collab3d.spi.FriendshipQuery;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * {@link FriendshipQuery} on top of the persisted friendship relation. The service layer
 * owns the repository access; the SPI (and its default policies) only sees the port.
 */
@Component
@RequiredArgsConstructor
public class UserFriendshipQuery implements FriendshipQuery {

    private final UserRepository userRepository;

    @Override
    public boolean areFriends(long ownerId, long friendId) {
        return userRepository.areFriends(ownerId, friendId);
    }
}
