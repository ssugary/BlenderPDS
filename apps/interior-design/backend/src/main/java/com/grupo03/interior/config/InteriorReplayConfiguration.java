package com.grupo03.interior.config;

import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateReducer;
import java.util.Map;
import java.util.function.BiConsumer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tools.jackson.databind.JsonNode;

/**
 * Folds the room log into {@link InteriorState} (HS1b). The handlers live in a table
 * keyed by kind, so this reducer never needs a {@code switch} over operation kinds.
 *
 * <p>Only the admin rules are folded: item existence and tombstones. Room size, item
 * positions, rotation, scale and finishes are pure last-writer-wins fields on the
 * client and do not affect admission.
 */
@Configuration
public class InteriorReplayConfiguration {

    @Bean
    SessionStateReducer<InteriorState> interiorStateReducer() {
        return new Reducer();
    }

    static final class Reducer implements SessionStateReducer<InteriorState> {

        private final Map<String, BiConsumer<InteriorState, JsonNode>> handlers = Map.of(
                "add_item", Reducer::reduceAdd,
                "remove_item", Reducer::reduceRemove,
                "set_transform", (state, operation) -> { },
                "set_finish", (state, operation) -> { },
                "set_room", (state, operation) -> { });

        @Override
        public InteriorState initial(SessionContext context) {
            return new InteriorState();
        }

        @Override
        public Class<InteriorState> stateType() {
            return InteriorState.class;
        }

        @Override
        public InteriorState reduce(InteriorState current, JsonNode operation, long seq) {
            String kind = operation.path("kind").asString("");
            BiConsumer<InteriorState, JsonNode> handler = handlers.get(kind);
            if (handler != null) {
                handler.accept(current, operation);
            }
            return current;
        }

        private static void reduceAdd(InteriorState state, JsonNode operation) {
            String itemId = operation.path("itemId").asString("");
            String catalogId = operation.path("catalogId").asString("");
            if (!itemId.isBlank() && !catalogId.isBlank()) {
                state.addItem(itemId, catalogId, stamp(operation));
            }
        }

        private static void reduceRemove(InteriorState state, JsonNode operation) {
            String itemId = operation.path("itemId").asString("");
            if (!itemId.isBlank()) {
                state.removeItem(itemId, stamp(operation));
            }
        }

        private static InteriorState.Stamp stamp(JsonNode operation) {
            JsonNode id = operation.path("id");
            return new InteriorState.Stamp(id.path("lamport").asLong(0), id.path("siteId").asString(""));
        }
    }
}
