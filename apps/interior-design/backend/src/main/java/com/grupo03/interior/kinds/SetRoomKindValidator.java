package com.grupo03.interior.kinds;

import dev.collab3d.spi.OperationKindValidator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** {@code set_room}: dimensions and finishes of the room itself (LWW per field). */
@Component
public class SetRoomKindValidator implements OperationKindValidator {

    public static final String KIND = "set_room";

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public void validate(JsonNode operation) {
        InteriorPayloads.roomNumber(operation, KIND, "width", InteriorPayloads.MIN_ROOM, InteriorPayloads.MAX_ROOM);
        InteriorPayloads.roomNumber(operation, KIND, "depth", InteriorPayloads.MIN_ROOM, InteriorPayloads.MAX_ROOM);
        InteriorPayloads.roomNumber(operation, KIND, "height", InteriorPayloads.MIN_HEIGHT, InteriorPayloads.MAX_HEIGHT);
        InteriorPayloads.color(operation, KIND, "wallColor");
        InteriorPayloads.color(operation, KIND, "floorColor");
        InteriorPayloads.materialId(operation, KIND, "floorMaterialId");
    }
}
