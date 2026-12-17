package dev.collab3d.service.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.model.Role;
import dev.collab3d.model.SessionStatus;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.JoinDecision;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionJoinPolicy;
import dev.collab3d.spi.defaults.ConfigurableJoinPolicy;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;

/**
 * The auto-configured default is the {@link ConfigurableJoinPolicy}, and with no
 * properties set it behaves exactly like {@code HostFriendJoinPolicy} did: host enters,
 * a friend of the host enters, anybody else gets 403 {@code NOT_FRIEND}.
 */
@SpringBootTest
class JoinModeConfigurationTest {

    private static final long HOST = 7L;

    @Autowired
    private List<SessionJoinPolicy> joinPolicies;

    @Test
    void theDefaultPolicyIsTheConfigurableOneInFriendMode() {
        assertThat(joinPolicies).hasSize(1);
        assertThat(joinPolicies.getFirst()).isInstanceOf(ConfigurableJoinPolicy.class);
    }

    @Test
    void withNoConfigurationTheFriendRuleIsUnchanged() {
        SessionContext active = new SessionContext(1L, "design", SessionStatus.ACTIVE, HOST,
                List.of(HOST), 0L);

        assertThat(policy().decide(active, actor(HOST), JoinRequest.none()).allowed()).isTrue();

        JoinDecision stranger = policy().decide(active, actor(999L), JoinRequest.none());
        assertThat(stranger.allowed()).isFalse();
        assertThat(stranger.statusIfDenied()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(stranger.code()).isEqualTo("NOT_FRIEND");
    }

    private SessionJoinPolicy policy() {
        return joinPolicies.getFirst();
    }

    private Actor actor(long userId) {
        return new Actor(userId, "user" + userId, Role.USER);
    }
}
