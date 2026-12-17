package com.grupo03.interior;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/**
 * Application 3 of the framework: a collaborative interior design room.
 *
 * <p>The app only declares its domain: the five operation kinds, the interior
 * catalog, the admission rules and the reduced state used by those rules. Identity,
 * rooms, ordering, the WebSocket protocol and snapshots still belong to the framework.
 */
@SpringBootApplication
public class InteriorDesignApplication {

    public static void main(String[] args) {
        SpringApplication.run(InteriorDesignApplication.class, args);
    }
}
