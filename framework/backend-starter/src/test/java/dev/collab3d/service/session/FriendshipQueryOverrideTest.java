package dev.collab3d.service.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.model.Role;
import dev.collab3d.model.SessionStatus;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.FriendshipQuery;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionJoinPolicy;
import dev.support.CustomFriendshipQueryConfiguration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

/**
 * The default {@link FriendshipQuery} is registered with {@code @ConditionalOnMissingBean}:
 * an application bean of the same type replaces it, and the default join policy uses the
 * application's answer.
 */
@SpringBootTest
@Import(CustomFriendshipQueryConfiguration.class)
class FriendshipQueryOverrideTest {

    private static final long HOST = 7L;

    @Autowired
    private FriendshipQuery friendshipQuery;

    @Autowired
    private List<SessionJoinPolicy> joinPolicies;

    @Test
    void applicationBeanReplacesTheDefaultFriendshipQuery() {
        assertThat(friendshipQuery)
                .isInstanceOf(CustomFriendshipQueryConfiguration.AlwaysFriendsQuery.class);
    }

    @Test
    void theDefaultJoinPolicyUsesTheApplicationFriendshipQuery() {
        SessionContext active = new SessionContext(1L, "design", SessionStatus.ACTIVE, HOST,
                List.of(HOST), 0L);
        Actor stranger = new Actor(999L, "stranger", Role.USER);

        assertThat(joinPolicies).hasSize(1);
        assertThat(joinPolicies.getFirst().decide(active, stranger, JoinRequest.none()).allowed())
                .isTrue();
    }
}
