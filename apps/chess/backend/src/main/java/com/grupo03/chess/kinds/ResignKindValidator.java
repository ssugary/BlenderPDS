package com.grupo03.chess.kinds;

import dev.collab3d.spi.InvalidOperationException;
import dev.collab3d.spi.OperationKindValidator;
import tools.jackson.databind.JsonNode;

/**
 * HS3 for {@code resign}: the side has to be named, because the reducer folds the log
 * without knowing who sent it. The admission policy checks that the side is the sender's.
 */
public class ResignKindValidator implements OperationKindValidator {

    @Override
    public String kind() {
        return "resign";
    }

    @Override
    public void validate(JsonNode operation) {
        String side = operation.path("side").asString("");
        if (!side.equals("w") && !side.equals("b")) {
            throw new InvalidOperationException("resign.side");
        }
    }
}
