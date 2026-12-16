package dev.collab3d.service.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.autoconfigure.Collab3dProperties;
import dev.collab3d.model.Role;
import dev.collab3d.model.SessionStatus;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.JoinDecision;
import dev.collab3d.spi.JoinMode;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionJoinPolicy;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;

/**
 * {@code collab3d.session.join.mode=allowlist} plus a list of user ids is enough for a
 * closed deployment: the property binds into {@link Collab3dProperties} and the default
 * policy is wired with it, with no application bean.
 */
@SpringBootTest(properties = {
        "collab3d.session.join.mode=allowlist",
        "collab3d.session.join.allowed-user-ids=101,102"
})
class AllowlistJoinModeTest {

    private static final long HOST = 7L;
    private static final long LISTED = 101L;
    private static final long UNLISTED = 9L;

    @Autowired
    private Collab3dProperties properties;

    @Autowired
    private List<SessionJoinPolicy> joinPolicies;

    @Test
    void theModeAndTheAllowListComeFromTheConfiguration() {
        assertThat(properties.session().join().mode()).isEqualTo(JoinMode.ALLOWLIST);
        assertThat(properties.session().join().allowedUserIds()).containsExactly(101L, 102L);
        // The other keys keep their defaults: one key set does not unbind the rest.
        assertThat(properties.session().maxParticipants()).isEqualTo(4);
    }

    @Test
    void theDefaultPolicyFollowsTheConfiguredAllowList() {
        SessionContext active = new SessionContext(1L, "chess", SessionStatus.ACTIVE, HOST,
                List.of(HOST), 0L);

        assertThat(policy().decide(active, actor(LISTED), JoinRequest.none()).allowed()).isTrue();
        assertThat(policy().decide(active, actor(HOST), JoinRequest.none()).allowed()).isTrue();

        JoinDecision unlisted = policy().decide(active, actor(UNLISTED), JoinRequest.none());
        assertThat(unlisted.allowed()).isFalse();
        assertThat(unlisted.statusIfDenied()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(unlisted.code()).isEqualTo("NOT_ALLOWED");
    }

    private SessionJoinPolicy policy() {
        return joinPolicies.getFirst();
    }

    private Actor actor(long userId) {
        return new Actor(userId, "user" + userId, Role.USER);
    }
}
