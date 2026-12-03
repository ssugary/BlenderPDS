package com.grupo03.chess;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateReducer;
import dev.collab3d.model.SessionStatus;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/** HS1b: the log folds into the board, and only admitted moves change it. */
class ChessStateReducerTest {

    private final ObjectMapper mapper = new ObjectMapper();
    private final SessionStateReducer<ChessState> reducer =
            new ChessReplayConfiguration().chessStateReducer();

    private final SessionContext context = new SessionContext(1L, "chess", SessionStatus.ACTIVE,
            7L, List.of(7L, 8L), 0L);

    @Test
    void startsFromTheStandardPosition() {
        ChessState initial = reducer.initial(context);

        assertThat(initial.sideToMove()).isEqualTo("w");
        assertThat(initial.at(ChessRules.square("e1"))).isEqualTo("wK");
        assertThat(reducer.stateType()).isEqualTo(ChessState.class);
    }

    @Test
    void aMoveUpdatesTheBoardAndPassesTheTurn() {
        ChessState next = reducer.reduce(ChessState.initial(), op("{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e4\"}"), 1);

        assertThat(next.sideToMove()).isEqualTo("b");
        assertThat(next.at(ChessRules.square("e4"))).isEqualTo("wP");
        assertThat(next.at(ChessRules.square("e2"))).isEmpty();
        assertThat(next.moveNumber()).isEqualTo(1);
    }

    @Test
    void anIllegalMoveLeavesTheStateUntouched() {
        ChessState start = ChessState.initial();

        ChessState next = reducer.reduce(start, op("{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e5\"}"), 1);

        assertThat(next).isSameAs(start);
    }

    @Test
    void resignEndsTheGameForTheOtherSide() {
        ChessState next = reducer.reduce(ChessState.initial(), op("{\"kind\":\"resign\",\"side\":\"b\"}"), 1);

        assertThat(next.result()).isEqualTo("WHITE_WIN");
        assertThat(next.resultReason()).isEqualTo("resign");
    }

    @Test
    void nothingChangesAfterTheGameIsOver() {
        ChessState over = reducer.reduce(ChessState.initial(), op("{\"kind\":\"resign\",\"side\":\"w\"}"), 1);

        ChessState ignored = reducer.reduce(over, op("{\"kind\":\"move\",\"from\":\"e2\",\"to\":\"e4\"}"), 2);

        assertThat(ignored).isSameAs(over);
    }

    private JsonNode op(String json) {
        return mapper.readTree(json);
    }
}
