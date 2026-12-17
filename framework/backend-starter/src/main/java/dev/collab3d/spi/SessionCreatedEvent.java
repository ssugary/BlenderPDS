package dev.collab3d.spi;

/** A room was created; the host is already registered as an inactive participant. */
public record SessionCreatedEvent(long sessionId, long hostId) {
}
