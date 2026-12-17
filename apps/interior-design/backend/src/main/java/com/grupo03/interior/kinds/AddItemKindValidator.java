package com.grupo03.interior.kinds;

import dev.collab3d.spi.OperationKindValidator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

/**
 * {@code add_item}: creates (or revives) a catalogue item with its transform and finish.
 * Whether the item already exists is decided by the admission policy and the CRDT fold,
 * not here.
 */
@Component
public class AddItemKindValidator implements OperationKindValidator {

    public static final String KIND = "add_item";

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public void validate(JsonNode operation) {
        InteriorPayloads.itemId(operation, KIND);
        InteriorPayloads.catalogId(operation, KIND);
        InteriorPayloads.transform(operation, KIND);
        InteriorPayloads.finish(operation, KIND);
    }
}
