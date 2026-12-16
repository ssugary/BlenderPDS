package com.grupo03.interior.kinds;

import dev.collab3d.spi.OperationKindValidator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/** {@code remove_item}: tombstones an item; it only needs the item id. */
@Component
public class RemoveItemKindValidator implements OperationKindValidator {

    public static final String KIND = "remove_item";

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public void validate(JsonNode operation) {
        InteriorPayloads.itemId(operation, KIND);
    }
}
