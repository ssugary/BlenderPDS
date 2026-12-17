package com.grupo03.interior.config;

import dev.collab3d.spi.Actor;
import dev.collab3d.spi.OperationAdmissionPolicy;
import dev.collab3d.spi.RejectReason;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateView;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * HS1 admission rules for an interior-design room.
 *
 * <ul>
 *   <li>{@code add_item}: any participant (creates or revives an item).</li>
 *   <li>{@code set_room}: any participant. Deliberate product decision: resizing the
 *       room or changing its wall/floor finish is not host-only — every participant can
 *       do it, and the operation converges like any other LWW field.</li>
 *   <li>{@code set_transform} / {@code set_finish}: the item must exist and not be
 *       tombstoned in the reduced state.</li>
 *   <li>{@code remove_item}: the item must have been added at least once; removing an
 *       already tombstoned item is idempotent and therefore admitted.</li>
 * </ul>
 *
 * <p>The rules sit in a table keyed by kind (no {@code switch}); the first denial is
 * answered to the sender and never enters the log. Identity comes from the actor, never
 * from the operation payload.
 */
@Component
public class InteriorAdmissionPolicy implements OperationAdmissionPolicy {

    @FunctionalInterface
    private interface Rule {
        Optional<RejectReason> check(InteriorState state, JsonNode operation);
    }

    private final Map<String, Rule> rules = Map.of(
            "add_item", (state, operation) -> Optional.empty(),
            "set_room", (state, operation) -> Optional.empty(),
            "remove_item", (state, operation) -> requireKnown(state, operation),
            "set_transform", (state, operation) -> requirePresent(state, operation),
            "set_finish", (state, operation) -> requirePresent(state, operation));

    @Override
    public boolean supports(String appType) {
        return "interior".equals(appType);
    }

    @Override
    public Optional<RejectReason> admit(SessionContext context, Actor actor, JsonNode operation,
                                        SessionStateView state) {
        String kind = operation.path("kind").asString("");
        Rule rule = rules.get(kind);
        if (rule == null) {
            return Optional.empty();
        }
        return rule.check(state.get(InteriorState.class).orElse(null), operation);
    }

    private static Optional<RejectReason> requireKnown(InteriorState state, JsonNode operation) {
        if (state == null) {
            return Optional.of(RejectReason.of("STATE_UNAVAILABLE", "o servidor não tem o estado desta sala"));
        }
        String itemId = operation.path("itemId").asString("");
        if (!state.hasItem(itemId)) {
            return Optional.of(RejectReason.of("ITEM_NOT_FOUND", "o móvel não existe nesta sala"));
        }
        return Optional.empty();
    }

    private static Optional<RejectReason> requirePresent(InteriorState state, JsonNode operation) {
        if (state == null) {
            return Optional.of(RejectReason.of("STATE_UNAVAILABLE", "o servidor não tem o estado desta sala"));
        }
        String itemId = operation.path("itemId").asString("");
        if (!state.hasItem(itemId)) {
            return Optional.of(RejectReason.of("ITEM_NOT_FOUND", "o móvel não existe nesta sala"));
        }
        if (!state.isPresent(itemId)) {
            return Optional.of(RejectReason.of("ITEM_REMOVED", "o móvel foi removido da sala"));
        }
        return Optional.empty();
    }
}
