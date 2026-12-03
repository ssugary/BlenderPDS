package dev.collab3d.spi.defaults;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import dev.collab3d.model.Role;
import dev.collab3d.model.SessionStatus;
import dev.collab3d.repository.UserRepository;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.JoinDecision;
import dev.collab3d.spi.JoinMode;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.spi.SessionContext;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

/**
 * HS5 as configuration: each {@link JoinMode} decides on its own, and every mode keeps the
 * two rules that belong to the room rather than to the mode — the host always enters their
 * own room, an ended room takes nobody.
 */
class ConfigurableJoinPolicyTest {

    private static final long HOST = 7L;
    private static final long FRIEND = 8L;
    private static final long STRANGER = 9L;

    private final UserRepository userRepository = mock(UserRepository.class);
    private final SessionContext active =
            new SessionContext(1L, "chess", SessionStatus.ACTIVE, HOST, List.of(HOST), 0L);
    private final SessionContext ended =
            new SessionContext(1L, "chess", SessionStatus.ENDED, HOST, List.of(HOST), 0L);

    @Test
    void friendModeLetsTheHostAndAFriendOfTheHostIn() {
        when(userRepository.areFriends(HOST, FRIEND)).thenReturn(true);
        ConfigurableJoinPolicy policy = policy(JoinMode.FRIEND, List.of());

        assertThat(policy.decide(active, actor(HOST), JoinRequest.none()).allowed()).isTrue();
        assertThat(policy.decide(active, actor(FRIEND), JoinRequest.none()).allowed()).isTrue();
    }

    @Test
    void friendModeRefusesAStrangerWithThePreRefactorAnswer() {
        ConfigurableJoinPolicy policy = policy(JoinMode.FRIEND, List.of());

        JoinDecision denied = policy.decide(active, actor(STRANGER), JoinRequest.none());

        assertThat(denied.allowed()).isFalse();
        assertThat(denied.statusIfDenied()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(denied.code()).isEqualTo("NOT_FRIEND");
    }

    @Test
    void openModeLetsAnyAuthenticatedUserIn() {
        ConfigurableJoinPolicy policy = policy(JoinMode.OPEN, List.of());

        assertThat(policy.decide(active, actor(STRANGER), JoinRequest.none()).allowed()).isTrue();
    }

    @Test
    void codeModeRefusesAJoinerThatPresentedNoCode() {
        ConfigurableJoinPolicy policy = policy(JoinMode.CODE, List.of());

        JoinDecision denied = policy.decide(active, actor(STRANGER), JoinRequest.none());

        assertThat(denied.allowed()).isFalse();
        assertThat(denied.statusIfDenied()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(denied.code()).isEqualTo("CODE_REQUIRED");
    }

    @Test
    void codeModeAcceptsTheCodeTheServiceAlreadyVerified() {
        ConfigurableJoinPolicy policy = policy(JoinMode.CODE, List.of());

        assertThat(policy.decide(active, actor(STRANGER), JoinRequest.withCode("AB12CD34EF")).allowed()).isTrue();
    }

    @Test
    void codeModeDoesNotAcceptFriendshipAsASubstituteForTheCode() {
        when(userRepository.areFriends(HOST, FRIEND)).thenReturn(true);
        ConfigurableJoinPolicy policy = policy(JoinMode.CODE, List.of());

        assertThat(policy.decide(active, actor(FRIEND), JoinRequest.none()).code()).isEqualTo("CODE_REQUIRED");
    }

    @Test
    void allowlistModeLetsAListedUserIn() {
        ConfigurableJoinPolicy policy = policy(JoinMode.ALLOWLIST, List.of(STRANGER));

        assertThat(policy.decide(active, actor(STRANGER), JoinRequest.none()).allowed()).isTrue();
    }

    @Test
    void allowlistModeRefusesAUserThatIsNotListed() {
        ConfigurableJoinPolicy policy = policy(JoinMode.ALLOWLIST, List.of(101L, 102L));

        JoinDecision denied = policy.decide(active, actor(STRANGER), JoinRequest.none());

        assertThat(denied.allowed()).isFalse();
        assertThat(denied.statusIfDenied()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(denied.code()).isEqualTo("NOT_ALLOWED");
    }

    @Test
    void theHostEntersInEveryMode() {
        for (JoinMode mode : JoinMode.values()) {
            assertThat(policy(mode, List.of()).decide(active, actor(HOST), JoinRequest.none()).allowed())
                    .as("host in %s mode", mode)
                    .isTrue();
        }
    }

    @Test
    void anEndedRoomTakesNobodyInEveryMode() {
        for (JoinMode mode : JoinMode.values()) {
            JoinDecision host = policy(mode, List.of(STRANGER)).decide(ended, actor(HOST), JoinRequest.withCode("X"));
            JoinDecision guest = policy(mode, List.of(STRANGER)).decide(ended, actor(STRANGER), JoinRequest.withCode("X"));

            assertThat(host.statusIfDenied()).as("%s mode, host", mode).isEqualTo(HttpStatus.CONFLICT);
            assertThat(host.code()).as("%s mode, host", mode).isEqualTo("SESSION_ENDED");
            assertThat(guest.allowed()).as("%s mode, guest", mode).isFalse();
        }
    }

    private ConfigurableJoinPolicy policy(JoinMode mode, List<Long> allowedUserIds) {
        return new ConfigurableJoinPolicy(mode, allowedUserIds, userRepository);
    }

    private Actor actor(long userId) {
        return new Actor(userId, "user" + userId, Role.USER);
    }
}
