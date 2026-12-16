package com.grupo03.interior.kinds;

import com.grupo03.interior.config.InteriorCatalog;
import dev.collab3d.spi.InvalidOperationException;
import java.util.regex.Pattern;
import tools.jackson.databind.JsonNode;

/**
 * Shape and range rules shared by the five interior-design kind validators. They mirror
 * the web app's {@code kinds/validation.ts} and the shared contracts files.
 */
final class InteriorPayloads {

    /** Record id of the room in the document; item ids may not collide with it. */
    static final String ROOM_RECORD_ID = "room";

    static final Pattern SAFE_ID = Pattern.compile("[a-z0-9_-]{1,100}");
    static final Pattern COLOR = Pattern.compile("#[0-9a-f]{6}");

    static final double MIN_ROOM = 2.0;
    static final double MAX_ROOM = 20.0;
    static final double MIN_HEIGHT = 2.0;
    static final double MAX_HEIGHT = 5.0;
    static final double MIN_SCALE = 0.05;
    static final double MAX_SCALE = 10.0;
    static final double MAX_POSITION = 20.0;
    static final double MAX_ROTATION = Math.PI * 2;

    private InteriorPayloads() {
    }

    static void itemId(JsonNode operation, String kind) {
        String id = safeId(operation.get("itemId"), kind, "itemId");
        if (ROOM_RECORD_ID.equals(id)) {
            throw new InvalidOperationException(kind + ".itemId");
        }
    }

    static void catalogId(JsonNode operation, String kind) {
        String id = safeId(operation.get("catalogId"), kind, "catalogId");
        if (!InteriorCatalog.hasItem(id)) {
            throw new InvalidOperationException(kind + ".catalogId");
        }
    }

    static void materialId(JsonNode operation, String kind, String field) {
        String id = safeId(operation.get(field), kind, field);
        if (!InteriorCatalog.hasMaterial(id)) {
            throw new InvalidOperationException(kind + "." + field);
        }
    }

    static void color(JsonNode operation, String kind, String field) {
        JsonNode node = operation.get(field);
        if (node == null || !node.isTextual() || !COLOR.matcher(node.asString()).matches()) {
            throw new InvalidOperationException(kind + "." + field);
        }
    }

    static void transform(JsonNode operation, String kind) {
        JsonNode transform = operation.get("transform");
        if (transform == null || !transform.isObject()) {
            throw new InvalidOperationException(kind + ".transform");
        }
        vector(transform.get("position"), kind + ".position", -MAX_POSITION, MAX_POSITION, 0.0, MAX_HEIGHT);
        vector(transform.get("rotation"), kind + ".rotation", -MAX_ROTATION, MAX_ROTATION);
        vector(transform.get("scale"), kind + ".scale", MIN_SCALE, MAX_SCALE);
    }

    static void finish(JsonNode operation, String kind) {
        JsonNode finish = operation.get("finish");
        if (finish == null || !finish.isObject()) {
            throw new InvalidOperationException(kind + ".finish");
        }
        JsonNode color = finish.get("color");
        JsonNode material = finish.get("materialId");
        if (color == null || !color.isTextual() || !COLOR.matcher(color.asString()).matches()) {
            throw new InvalidOperationException(kind + ".finish.color");
        }
        if (material == null || !material.isTextual()
                || !SAFE_ID.matcher(material.asString()).matches()
                || !InteriorCatalog.hasMaterial(material.asString())) {
            throw new InvalidOperationException(kind + ".finish.materialId");
        }
    }

    static void roomNumber(JsonNode operation, String kind, String field, double min, double max) {
        JsonNode node = operation.get(field);
        if (node == null || !node.isNumber()) {
            throw new InvalidOperationException(kind + "." + field);
        }
        double value = node.asDouble();
        if (!Double.isFinite(value) || value < min || value > max) {
            throw new InvalidOperationException(kind + "." + field);
        }
    }

    private static String safeId(JsonNode node, String kind, String field) {
        if (node == null || !node.isTextual()) {
            throw new InvalidOperationException(kind + "." + field);
        }
        String value = node.asString();
        if (!SAFE_ID.matcher(value).matches()) {
            throw new InvalidOperationException(kind + "." + field);
        }
        return value;
    }

    /** Three finite numbers; x/z bounds are checked together (y within the room height). */
    private static void vector(JsonNode node, String field, double min, double max) {
        vector(node, field, min, max, min, max);
    }

    private static void vector(JsonNode node, String field, double minXZ, double maxXZ,
                               double minY, double maxY) {
        if (node == null || !node.isArray() || node.size() != 3) {
            throw new InvalidOperationException(field);
        }
        for (int index = 0; index < 3; index++) {
            JsonNode value = node.get(index);
            if (value == null || !value.isNumber() || !Double.isFinite(value.asDouble())) {
                throw new InvalidOperationException(field);
            }
        }
        double x = node.get(0).asDouble();
        double y = node.get(1).asDouble();
        double z = node.get(2).asDouble();
        if (x < minXZ || x > maxXZ || z < minXZ || z > maxXZ || y < minY || y > maxY) {
            throw new InvalidOperationException(field);
        }
    }
}
