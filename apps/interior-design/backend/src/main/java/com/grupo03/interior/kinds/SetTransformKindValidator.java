package com.grupo03.interior.kinds;

import dev.collab3d.spi.OperationKindValidator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** {@code set_transform}: moves, rotates and scales an existing item (LWW per component). */
@Component
public class SetTransformKindValidator implements OperationKindValidator {

    public static final String KIND = "set_transform";

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public void validate(JsonNode operation) {
        InteriorPayloads.itemId(operation, KIND);
        InteriorPayloads.transform(operation, KIND);
    }
}
