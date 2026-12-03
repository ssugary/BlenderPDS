package com.grupo03.chess;

import com.grupo03.chess.kinds.MoveKindValidator;
import com.grupo03.chess.kinds.ResignKindValidator;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateReducer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.JsonNode;

/**
 * Folds the match log into the board (HS1b).
 *
 * <p>Kinds: {@code move{from,to}} and {@code resign{side}}. A move that is not legal is not
 * applied here — the admission policy is what refuses it, so this stays a total function
 * over the log: replaying any admitted log always rebuilds the same board.
 */
@Configuration
public class ChessReplayConfiguration {

    @Bean
    SessionStateReducer<ChessState> chessStateReducer() {
        return new ChessStateReducer();
    }

    @Bean
    MoveKindValidator moveKindValidator() {
        return new MoveKindValidator();
    }

    @Bean
    ResignKindValidator resignKindValidator() {
        return new ResignKindValidator();
    }

    static final class ChessStateReducer implements SessionStateReducer<ChessState> {

        @Override
        public ChessState initial(SessionContext context) {
            return ChessState.initial();
        }

        @Override
        public Class<ChessState> stateType() {
            return ChessState.class;
        }

        @Override
        public ChessState reduce(ChessState current, JsonNode operation, long seq) {
            if (current.over()) {
                return current;
            }

            String kind = operation.path("kind").asString("");
            return switch (kind) {
                case "move" -> reduceMove(current, operation);
                case "resign" -> reduceResign(current, operation);
                default -> current;
            };
        }

        private ChessState reduceMove(ChessState current, JsonNode operation) {
            int from = ChessRules.square(operation.path("from").asString(""));
            int to = ChessRules.square(operation.path("to").asString(""));
            if (!ChessRules.isLegal(current, from, to)) {
                return current;
            }
            return ChessRules.apply(current, from, to);
        }

        private ChessState reduceResign(ChessState current, JsonNode operation) {
            String side = operation.path("side").asString("");
            if (!side.equals("w") && !side.equals("b")) {
                return current;
            }
            return ChessRules.resigned(current, side);
        }
    }
}
