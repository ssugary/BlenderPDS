package dev.support;

import dev.collab3d.spi.FriendshipQuery;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

/**
 * Replaces the framework's default {@link FriendshipQuery} with one that says everybody is
 * a friend, for {@code FriendshipQueryOverrideTest}.
 *
 * <p>Lives in {@code dev.support}, outside {@code dev.collab3d}, so it is imported only by
 * the test that needs it (see {@link RejectColorPolicyConfiguration}).
 */
@TestConfiguration(proxyBeanMethods = false)
public class CustomFriendshipQueryConfiguration {

    @Bean
    FriendshipQuery alwaysFriendsQuery() {
        return new AlwaysFriendsQuery();
    }

    /** Test double: every pair is a friendship. */
    public static final class AlwaysFriendsQuery implements FriendshipQuery {

        @Override
        public boolean areFriends(long ownerId, long friendId) {
            return true;
        }
    }
}
