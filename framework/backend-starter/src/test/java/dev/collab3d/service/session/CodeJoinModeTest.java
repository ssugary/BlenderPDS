package dev.collab3d.service.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import dev.collab3d.service.mail.EmailService;
import dev.collab3d.model.Session;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.service.user.UserService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/**
 * {@code collab3d.session.join.mode=code}: a deployment (a chess match, say) needs no join
 * bean, only the property. Both doors — the REST join and the WebSocket handshake — refuse
 * a non-friend without the room's code, and a code that is not the room's is refused
 * wherever it is presented.
 */
@SpringBootTest(properties = "collab3d.session.join.mode=code")
class CodeJoinModeTest {

    private static final String PASSWORD = "senha12345";

    @Autowired
    private UserService userService;

    @Autowired
    private SessionService sessionService;

    @MockitoBean
    private EmailService emailService;

    private Long host;
    private Long guest;

    @AfterEach
    void cleanUp() {
        for (Long userId : new Long[] {guest, host}) {
            if (userId == null) {
                continue;
            }
            try {
                userService.delete(userId);
            } catch (RuntimeException ignored) {
                // the test may have deleted it already
            }
        }
    }

    @Test
    void aNonFriendNeedsTheRoomsCodeOnTheRestDoor() {
        Session session = room();

        assertThatThrownBy(() -> sessionService.joinSession(session.getId(), guest))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("código");

        assertThatThrownBy(() -> sessionService.joinSession(session.getId(), guest,
                JoinRequest.withCode("NAO-E-ESTE-CODIGO")))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("inválido");

        assertThat(sessionService.joinSession(session.getId(), guest,
                JoinRequest.withCode(session.getCode()))).isNotNull();
    }

    @Test
    void theHandshakeAppliesTheSameRule() {
        Session session = room();

        assertThatThrownBy(() -> sessionService.connectParticipant(session.getId(), guest))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("código");

        assertThat(sessionService.connectParticipant(session.getId(), guest,
                JoinRequest.withCode(session.getCode())).isActive()).isTrue();
    }

    @Test
    void theHostEntersItsOwnRoomWithoutACode() {
        Session session = room();

        assertThat(sessionService.connectParticipant(session.getId(), host).isActive()).isTrue();
    }

    /** A room with its host already inside, plus a guest who is not a friend. */
    private Session room() {
        host = user("code-host");
        guest = user("code-guest");

        Session session = sessionService.createSession(host);
        sessionService.joinSession(session.getId(), host);
        return session;
    }

    private Long user(String nickname) {
        Long id = userService.register(nickname, nickname + "@example.com", PASSWORD).getId();
        userService.confirmEmail(id);
        return id;
    }
}
