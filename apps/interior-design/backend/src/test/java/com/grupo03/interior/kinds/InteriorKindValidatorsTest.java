package com.grupo03.interior.kinds;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import dev.collab3d.spi.InvalidOperationException;
import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Direct checks of the five validators beyond the shared contract files. */
class InteriorKindValidatorsTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String TRANSFORM =
            "{\"position\":[0,0,0],\"rotation\":[0,0,0],\"scale\":[1,1,1]}";

    private final AddItemKindValidator addItem = new AddItemKindValidator();
    private final RemoveItemKindValidator removeItem = new RemoveItemKindValidator();
    private final SetTransformKindValidator setTransform = new SetTransformKindValidator();
    private final SetFinishKindValidator setFinish = new SetFinishKindValidator();
    private final SetRoomKindValidator setRoom = new SetRoomKindValidator();

    @Test
    void addItemNeedsCatalogTransformAndFinish() {
        assertDoesNotThrow(() -> addItem.validate(json(
                "{\"itemId\":\"item-1\",\"catalogId\":\"sofa\",\"transform\":" + TRANSFORM
                        + ",\"finish\":{\"color\":\"#aabbcc\",\"materialId\":\"fabric\"}}")));

        assertThrows(InvalidOperationException.class, () -> addItem.validate(json(
                "{\"itemId\":\"item-1\",\"catalogId\":\"unknown\",\"transform\":" + TRANSFORM
                        + ",\"finish\":{\"color\":\"#aabbcc\",\"materialId\":\"fabric\"}}")));
        assertThrows(InvalidOperationException.class, () -> addItem.validate(json(
                "{\"itemId\":\"item-1\",\"catalogId\":\"sofa\",\"transform\":" + TRANSFORM + "}")));
        assertThrows(InvalidOperationException.class, () -> addItem.validate(json(
                "{\"itemId\":\"room\",\"catalogId\":\"sofa\",\"transform\":" + TRANSFORM
                        + ",\"finish\":{\"color\":\"#aabbcc\",\"materialId\":\"fabric\"}}")));
    }

    @Test
    void removeItemOnlyNeedsTheItemId() {
        assertDoesNotThrow(() -> removeItem.validate(json("{\"itemId\":\"item-1\"}")));
        assertThrows(InvalidOperationException.class, () -> removeItem.validate(json("{}")));
        assertThrows(InvalidOperationException.class, () -> removeItem.validate(json("{\"itemId\":\"room\"}")));
        assertThrows(InvalidOperationException.class, () -> removeItem.validate(json(
                "{\"itemId\":\"" + "x".repeat(101) + "\"}")));
    }

    @Test
    void setTransformChecksEveryVector() {
        assertDoesNotThrow(() -> setTransform.validate(json(
                "{\"itemId\":\"item-1\",\"transform\":" + TRANSFORM + "}")));
        assertThrows(InvalidOperationException.class, () -> setTransform.validate(json(
                "{\"itemId\":\"item-1\",\"transform\":{\"position\":[0,0,0],\"rotation\":[0,0,0],\"scale\":[1,1,99]}}")));
        assertThrows(InvalidOperationException.class, () -> setTransform.validate(json(
                "{\"itemId\":\"item-1\",\"transform\":{\"position\":[21,0,0],\"rotation\":[0,0,0],\"scale\":[1,1,1]}}")));
    }

    @Test
    void setFinishNeedsColorAndKnownMaterial() {
        assertDoesNotThrow(() -> setFinish.validate(json(
                "{\"itemId\":\"item-1\",\"color\":\"#000000\",\"materialId\":\"glass\"}")));
        assertThrows(InvalidOperationException.class, () -> setFinish.validate(json(
                "{\"itemId\":\"item-1\",\"color\":\"#000000\",\"materialId\":\"steel\"}")));
        assertThrows(InvalidOperationException.class, () -> setFinish.validate(json(
                "{\"itemId\":\"item-1\",\"color\":\"#00000\",\"materialId\":\"glass\"}")));
    }

    @Test
    void setRoomLimitsDimensionsAndMaterials() {
        assertDoesNotThrow(() -> setRoom.validate(json(
                "{\"width\":5,\"depth\":4,\"height\":2.7,\"wallColor\":\"#f1eee8\","
                        + "\"floorColor\":\"#d9c3a5\",\"floorMaterialId\":\"light_wood\"}")));
        assertThrows(InvalidOperationException.class, () -> setRoom.validate(json(
                "{\"width\":1.99,\"depth\":4,\"height\":2.7,\"wallColor\":\"#f1eee8\","
                        + "\"floorColor\":\"#d9c3a5\",\"floorMaterialId\":\"light_wood\"}")));
        assertThrows(InvalidOperationException.class, () -> setRoom.validate(json(
                "{\"width\":5,\"depth\":4,\"height\":5.01,\"wallColor\":\"#f1eee8\","
                        + "\"floorColor\":\"#d9c3a5\",\"floorMaterialId\":\"light_wood\"}")));
        assertThrows(InvalidOperationException.class, () -> setRoom.validate(json(
                "{\"width\":5,\"depth\":4,\"height\":2.7,\"wallColor\":\"#f1eee8\","
                        + "\"floorColor\":\"#d9c3a5\",\"floorMaterialId\":\"stone\"}")));
    }

    @Test
    void everyKindDeclaresTheWireNameTheClientUses() {
        List<String> kinds = List.of(addItem.kind(), removeItem.kind(), setTransform.kind(),
                setFinish.kind(), setRoom.kind());

        assertEquals(List.of("add_item", "remove_item", "set_transform", "set_finish", "set_room"), kinds);
    }

    private static JsonNode json(String raw) {
        return JSON.readTree(raw);
    }
}
