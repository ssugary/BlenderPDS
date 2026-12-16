package com.grupo03.interior.config;

import java.util.Set;

/**
 * Static catalogue of furniture and finishes, duplicated on the server only as the set
 * of ids the validators accept. The full catalogue (names, dimensions, suggested colors)
 * lives in the web app's pure TypeScript module; both sides must list the same ids
 * (covered by the shared contracts).
 */
public final class InteriorCatalog {

    public static final Set<String> ITEM_IDS = Set.of(
            "sofa",
            "armchair",
            "coffee_table",
            "dining_table",
            "chair",
            "bookshelf",
            "bed",
            "wardrobe",
            "rug",
            "lamp",
            "plant",
            "tv");

    public static final Set<String> MATERIAL_IDS = Set.of(
            "light_wood",
            "dark_wood",
            "fabric",
            "metal",
            "glass",
            "lacquer");

    private InteriorCatalog() {
    }

    public static boolean hasItem(String id) {
        return id != null && ITEM_IDS.contains(id);
    }

    public static boolean hasMaterial(String id) {
        return id != null && MATERIAL_IDS.contains(id);
    }
}
