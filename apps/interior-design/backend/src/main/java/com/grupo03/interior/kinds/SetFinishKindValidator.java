package com.grupo03.interior.kinds;

import dev.collab3d.spi.OperationKindValidator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** {@code set_finish}: changes an item's color and material (LWW per field). */
@Component
public class SetFinishKindValidator implements OperationKindValidator {

    public static final String KIND = "set_finish";

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public void validate(JsonNode operation) {
        InteriorPayloads.itemId(operation, KIND);
        InteriorPayloads.color(operation, KIND, "color");
        InteriorPayloads.materialId(operation, KIND, "materialId");
    }
}
