package dev.collab3d.dto;

import jakarta.validation.constraints.Size;

/**
 * Input of {@code POST /sessions/{id}/join|leave|end}. The acting user is the
 * authenticated one; {@code userId} survives one version for older clients, is ignored,
 * and a value that contradicts the session is refused with 403.
 *
 * <p>{@code code} is the room's short code the joiner typed. It is optional (leave and
 * end ignore it, and the friend rule does not need it) and additive: a client that does
 * not send it keeps working, except in a deployment whose
 * {@code collab3d.session.join.mode} requires it.
 */
public record SessionJoinDto(Long userId, @Size(max = 32) String code) {

    public SessionJoinDto(Long userId) {
        this(userId, null);
    }
}
