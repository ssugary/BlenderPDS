package com.grupo03.interior.config;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.model.SessionStatus;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionStateReducer;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The reduced state: item existence follows the same add/remove stamps as the client. */
class InteriorStateReducerTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final SessionStateReducer<InteriorState> reducer =
            new InteriorReplayConfiguration().interiorStateReducer();
    private final SessionContext context =
            new SessionContext(1L, "interior", SessionStatus.ACTIVE, 1L, List.of(1L), 0L);

    @Test
    void startsEmpty() {
        InteriorState state = reducer.initial(context);
        assertThat(state.ids()).isEmpty();
        assertThat(reducer.stateType()).isEqualTo(InteriorState.class);
    }

    @Test
    void addThenRemoveTurnsTheItemIntoATombstone() {
        InteriorState state = reducer.initial(context);
        state = reducer.reduce(state, op("add_item", "item-1", 1, "a"), 1);
        assertThat(state.hasItem("item-1")).isTrue();
        assertThat(state.isPresent("item-1")).isTrue();
        assertThat(state.catalogOf("item-1")).isEqualTo("sofa");

        state = reducer.reduce(state, op("remove_item", "item-1", 2, "a"), 2);
        assertThat(state.hasItem("item-1")).isTrue();
        assertThat(state.isPresent("item-1")).isFalse();
    }

    @Test
    void aNewerAddRevivesTheItem() {
        InteriorState state = reducer.initial(context);
        state = reducer.reduce(state, op("add_item", "item-1", 1, "a"), 1);
        state = reducer.reduce(state, op("remove_item", "item-1", 2, "a"), 2);
        state = reducer.reduce(state, op("add_item", "item-1", 3, "b"), 3);

        assertThat(state.isPresent("item-1")).isTrue();
    }

    @Test
    void anOlderAddDoesNotReviveTheItem() {
        InteriorState state = reducer.initial(context);
        state = reducer.reduce(state, op("add_item", "item-1", 5, "a"), 1);
        state = reducer.reduce(state, op("remove_item", "item-1", 6, "a"), 2);
        state = reducer.reduce(state, op("add_item", "item-1", 3, "b"), 3);

        assertThat(state.isPresent("item-1")).isFalse();
    }

    @Test
    void removalOfAnUnknownItemIsIgnored() {
        InteriorState state = reducer.reduce(reducer.initial(context), op("remove_item", "ghost", 1, "a"), 1);
        assertThat(state.hasItem("ghost")).isFalse();
    }

    @Test
    void setRoomAndTransformsDoNotTouchItemExistence() {
        InteriorState state = reducer.initial(context);
        JsonNode room = JSON.readTree("""
                {"kind":"set_room","id":{"lamport":1,"siteId":"a"}}
                """);
        state = reducer.reduce(state, room, 1);
        assertThat(state.ids()).isEmpty();
    }

    private JsonNode op(String kind, String itemId, long lamport, String site) {
        String catalog = "add_item".equals(kind) ? ",\"catalogId\":\"sofa\"" : "";
        return JSON.readTree("{\"kind\":\"" + kind + "\",\"itemId\":\"" + itemId + "\"" + catalog
                + ",\"id\":{\"lamport\":" + lamport + ",\"siteId\":\"" + site + "\"}}");
    }
}
