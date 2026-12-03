package com.grupo03.chess.kinds;

import dev.collab3d.spi.InvalidOperationException;
import dev.collab3d.spi.OperationKindValidator;
import tools.jackson.databind.JsonNode;

/**
 * HS3 for {@code move}: the shape only — two coordinates on the board, and an optional
 * promotion piece. Whether the move is legal is {@code ChessAdmissionPolicy}'s job, because
 * it needs the board.
 */
public class MoveKindValidator implements OperationKindValidator {

    @Override
    public String kind() {
        return "move";
    }

    @Override
    public void validate(JsonNode operation) {
        if (!square(operation.path("from").asString(null))) {
            throw new InvalidOperationException("move.from");
        }
        if (!square(operation.path("to").asString(null))) {
            throw new InvalidOperationException("move.to");
        }

        JsonNode promotion = operation.path("promotion");
        if (!promotion.isMissingNode() && !promotion.isNull()) {
            String piece = promotion.asString("");
            if (!piece.equals("q") && !piece.equals("r") && !piece.equals("b") && !piece.equals("n")) {
                throw new InvalidOperationException("move.promotion");
            }
        }
    }

    private boolean square(String value) 
    {
        return value != null
                && value.length() == 2
                && value.charAt(0) >= 'a' && value.charAt(0) <= 'h'
                && value.charAt(1) >= '1' && value.charAt(1) <= '8';
    }
}
