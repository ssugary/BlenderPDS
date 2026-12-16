package com.grupo03.interior.config;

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
import tools.jackson.databind.json.JsonMapper;

/** HS1: item edits require a live item; any participant may resize the room. */
class InteriorAdmissionPolicyTest {

    private static final long HOST = 7L;
    private static final long GUEST = 8L;

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final InteriorAdmissionPolicy policy = new InteriorAdmissionPolicy();
    private final SessionContext context =
            new SessionContext(1L, "interior", SessionStatus.ACTIVE, HOST, List.of(HOST, GUEST), 0L);

    @Test
    void servesOnlyTheInteriorApp() {
        assertThat(policy.supports("interior")).isTrue();
        assertThat(policy.supports("design")).isFalse();
        assertThat(policy.supports("chess")).isFalse();
    }

    @Test
    void anyParticipantMayResizeTheRoom() {
        JsonNode room = JSON.readTree("""
                {"kind":"set_room","width":6,"depth":4,"height":2.7,
                 "wallColor":"#ffffff","floorColor":"#cccccc","floorMaterialId":"light_wood"}
                """);

        assertThat(policy.admit(context, actor(HOST), room, view(InteriorStateStub.withItem("item-1")))).isEmpty();
        assertThat(policy.admit(context, actor(GUEST), room, view(InteriorStateStub.withItem("item-1")))).isEmpty();
    }

    @Test
    void anyParticipantMayAddAnItem() {
        JsonNode add = JSON.readTree("""
                {"kind":"add_item","itemId":"item-2","catalogId":"lamp"}
                """);

        assertThat(policy.admit(context, actor(GUEST), add, view(InteriorStateStub.withItem("item-1")))).isEmpty();
    }

    @Test
    void setTransformAndSetFinishRequireAnExistingLiveItem() {
        InteriorState empty = new InteriorState();
        assertThat(reject("set_transform", "item-1", view(empty)).code()).isEqualTo("ITEM_NOT_FOUND");
        assertThat(reject("set_finish", "item-1", view(empty)).code()).isEqualTo("ITEM_NOT_FOUND");

        InteriorState live = InteriorStateStub.withItem("item-1");
        assertThat(policy.admit(context, actor(GUEST), op("set_transform", "item-1"), view(live))).isEmpty();
        assertThat(policy.admit(context, actor(GUEST), op("set_finish", "item-1"), view(live))).isEmpty();
    }

    @Test
    void editsOnARemovedItemAreRefused() {
        InteriorState tombstoned = InteriorStateStub.withItem("item-1");
        tombstoned.removeItem("item-1", new InteriorState.Stamp(9, "site-a"));

        assertThat(reject("set_transform", "item-1", view(tombstoned)).code()).isEqualTo("ITEM_REMOVED");
        assertThat(reject("set_finish", "item-1", view(tombstoned)).code()).isEqualTo("ITEM_REMOVED");
    }

    @Test
    void removeRequiresTheItemToHaveBeenAddedAtLeastOnce() {
        assertThat(reject("remove_item", "ghost", view(new InteriorState())).code()).isEqualTo("ITEM_NOT_FOUND");

        InteriorState live = InteriorStateStub.withItem("item-1");
        assertThat(policy.admit(context, actor(GUEST), op("remove_item", "item-1"), view(live))).isEmpty();
    }

    @Test
    void withoutReducedStateItemRulesAnswerStateUnavailable() {
        SessionStateView empty = new SessionStateView() {
            @Override
            public <S> Optional<S> get(Class<S> type) {
                return Optional.empty();
            }
        };

        assertThat(policy.admit(context, actor(GUEST), op("set_transform", "item-1"), empty)
                .orElseThrow().code()).isEqualTo("STATE_UNAVAILABLE");
        // add_item and set_room do not depend on the reduced state.
        assertThat(policy.admit(context, actor(GUEST), op("add_item", "item-1"), empty)).isEmpty();
    }

    private RejectReason reject(String kind, String itemId, SessionStateView view) {
        Optional<RejectReason> reason = policy.admit(context, actor(GUEST), op(kind, itemId), view);
        assertThat(reason).isPresent();
        return reason.get();
    }

    private SessionStateView view(InteriorState state) {
        return new SessionStateView() {
            @Override
            public <S> Optional<S> get(Class<S> type) {
                return type == InteriorState.class ? Optional.of(type.cast(state)) : Optional.empty();
            }
        };
    }

    private Actor actor(long userId) {
        return new Actor(userId, "user" + userId, Role.USER);
    }

    private JsonNode op(String kind, String itemId) {
        return JSON.readTree("{\"kind\":\"" + kind + "\",\"itemId\":\"" + itemId + "\"}");
    }

    private static final class InteriorStateStub {

        static InteriorState withItem(String itemId) {
            InteriorState state = new InteriorState();
            state.addItem(itemId, "sofa", new InteriorState.Stamp(1, "site-a"));
            return state;
        }
    }
}
