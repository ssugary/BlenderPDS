package com.grupo03.chess;

import dev.collab3d.spi.Actor;
import dev.collab3d.spi.OperationAdmissionPolicy;
import dev.collab3d.spi.RejectReason;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateView;
import java.util.List;
import java.util.Optional;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * HS1 for a chess match: the server decides whose move it is, whether the move is legal and
 * whether the game is still running.
 *
 * <p>This is the whole reason the second instance exists. The editor trusts the client
 * because every object write commutes; here it cannot — an out-of-turn or illegal move
 * must never enter the log, or two clients would derive different boards from the same
 * log forever.
 *
 * <p>Seats come from the room, not from the payload: the host plays white and the first
 * other participant (by join order) plays black. A third person is a spectator, and the
 * capacity policy is what normally stops one from joining at all.
 */
@Component
public class ChessAdmissionPolicy implements OperationAdmissionPolicy {

    @Override
    public boolean supports(String appType) {
        return "chess".equals(appType);
    }

    @Override
    public Optional<RejectReason> admit(SessionContext context, Actor actor, JsonNode operation,
                                        SessionStateView state) {
        ChessState board = state.get(ChessState.class).orElse(null);
        if (board == null) {
            // The room has no reducer: nothing can be judged, so nothing is admitted.
            return Optional.of(RejectReason.of("STATE_UNAVAILABLE", "o servidor não tem o tabuleiro desta sala"));
        }

        String kind = operation.path("kind").asString("");
        boolean white = actor.userId() == context.hostId();
        boolean black = isBlackSeat(context, actor.userId());

        return switch (kind) {
            case "move" -> admitMove(board, operation, white, black);
            case "resign" -> admitResign(board, operation, white, black);
            default -> Optional.empty();
        };
    }

    private Optional<RejectReason> admitMove(ChessState board, JsonNode operation, boolean white, boolean black) {
        if (board.over()) {
            return Optional.of(RejectReason.of("GAME_OVER", "a partida já terminou"));
        }
        if (!white && !black) {
            return Optional.of(RejectReason.of("SPECTATOR", "espectador não joga"));
        }

        String side = white ? "w" : "b";
        if (!board.sideToMove().equals(side)) {
            return Optional.of(RejectReason.of("NOT_YOUR_TURN", "não é a sua vez"));
        }

        int from = ChessRules.square(operation.path("from").asString(""));
        int to = ChessRules.square(operation.path("to").asString(""));
        if (!ChessRules.isLegal(board, from, to)) {
            return Optional.of(RejectReason.of("ILLEGAL_MOVE", "lance ilegal"));
        }

        return Optional.empty();
    }

    private Optional<RejectReason> admitResign(ChessState board, JsonNode operation, boolean white, boolean black) {
        if (board.over()) {
            return Optional.of(RejectReason.of("GAME_OVER", "a partida já terminou"));
        }
        if (!white && !black) {
            return Optional.of(RejectReason.of("SPECTATOR", "espectador não joga"));
        }

        // The operation carries the side it resigns for, so the reducer needs no actor;
        // it must be the actor's own side, or white could resign for black.
        String declared = operation.path("side").asString("");
        String own = white ? "w" : "b";
        if (!declared.equals(own)) {
            return Optional.of(RejectReason.of("NOT_YOUR_SIDE", "você só pode desistir pelo seu lado"));
        }

        return Optional.empty();
    }

    private boolean isBlackSeat(SessionContext context, long userId) {
        if (userId == context.hostId()) {
            return false;
        }
        List<Long> participants = context.participantIdsByJoinOrder();
        return participants.stream().anyMatch(id -> id == userId)
                && participants.stream().filter(id -> id != context.hostId()).findFirst()
                        .map(id -> id == userId)
                        .orElse(false);
    }
}
