package com.grupo03.chess;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.model.Role;
import dev.collab3d.model.SessionStatus;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.RejectReason;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateView;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** HS1: only the player to move, with a legal move, while the game is running. */
class ChessAdmissionPolicyTest {

    private static final long WHITE = 7L;
    private static final long BLACK = 8L;
    private static final long SPECTATOR = 9L;

    private final ObjectMapper mapper = new ObjectMapper();
    private final ChessAdmissionPolicy policy = new ChessAdmissionPolicy();
    private final SessionContext context =
            new SessionContext(1L, "chess", SessionStatus.ACTIVE, WHITE, List.of(WHITE, BLACK), 0L);

    @Test
    void servesOnlyTheChessApp() {
        assertThat(policy.supports("chess")).isTrue();
        assertThat(policy.supports("design")).isFalse();
    }

    @Test
    void admitsAWhiteMoveWhileWhiteIsToMove() {
        assertThat(policy.admit(context, actor(WHITE), op("""
                {"kind":"move","from":"e2","to":"e4"}
                """), view(ChessState.initial()))).isEmpty();
    }

    @Test
    void refusesBlackBeforeItsTurn() {
        RejectReason reason = reject(actor(BLACK), "{\"kind\":\"move\",\"from\":\"e7\",\"to\":\"e5\"}",
                ChessState.initial());

        assertThat(reason.code()).isEqualTo("NOT_YOUR_TURN");
    }

    @Test
    void refusesAnIllegalMoveFromThePlayerToMove() {
        RejectReason reason = reject(actor(WHITE), "{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e5\"}",
                ChessState.initial());

        assertThat(reason.code()).isEqualTo("ILLEGAL_MOVE");
    }

    @Test
    void refusesAThirdParticipant() {
        RejectReason reason = reject(actor(SPECTATOR), "{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e4\"}",
                ChessState.initial());

        assertThat(reason.code()).isEqualTo("SPECTATOR");
    }

    @Test
    void refusesAnythingAfterTheGameEnded() {
        ChessState over = ChessState.initial().withResult("WHITE_WIN", "resign");

        RejectReason move = reject(actor(WHITE), "{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e4\"}", over);
        RejectReason resign = reject(actor(WHITE), "{\"kind\":\"resign\",\"side\":\"w\"}", over);

        assertThat(move.code()).isEqualTo("GAME_OVER");
        assertThat(resign.code()).isEqualTo("GAME_OVER");
    }

    @Test
    void resignIsAcceptedOnlyForTheActorsOwnSide() {
        assertThat(policy.admit(context, actor(BLACK), op("{\"kind\":\"resign\",\"side\":\"b\"}"),
                view(ChessState.initial()))).isEmpty();

        RejectReason reason = reject(actor(WHITE), "{\"kind\":\"resign\",\"side\":\"b\"}",
                ChessState.initial());

        assertThat(reason.code()).isEqualTo("NOT_YOUR_SIDE");
    }

    @Test
    void withoutABoardNothingIsAdmitted() {
        SessionStateView empty = new SessionStateView() {
            @Override
            public <S> Optional<S> get(Class<S> type) {
                return Optional.empty();
            }
        };

        Optional<RejectReason> reason = policy.admit(context, actor(WHITE),
                op("{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e4\"}"), empty);

        assertThat(reason).isPresent();
        assertThat(reason.get().code()).isEqualTo("STATE_UNAVAILABLE");
    }

    private RejectReason reject(Actor actor, String json, ChessState state) {
        Optional<RejectReason> reason = policy.admit(context, actor, op(json), view(state));
        assertThat(reason).isPresent();
        return reason.get();
    }

    private SessionStateView view(ChessState state) {
        return new SessionStateView() {
            @Override
            public <S> Optional<S> get(Class<S> type) {
                return type == ChessState.class ? Optional.of(type.cast(state)) : Optional.empty();
            }
        };
    }

    private Actor actor(long userId) {
        return new Actor(userId, "user" + userId, Role.USER);
    }

    private JsonNode op(String json) {
        return mapper.readTree(json);
    }
}
