package dev.collab3d.spi.defaults;

import dev.collab3d.model.SessionStatus;
import dev.collab3d.repository.UserRepository;
import dev.collab3d.spi.Actor;
import dev.collab3d.spi.JoinDecision;
import dev.collab3d.spi.JoinMode;
import dev.collab3d.spi.JoinRequest;
import dev.collab3d.spi.SessionContext;
import dev.collab3d.spi.SessionJoinPolicy;
import java.util.List;
import java.util.Objects;
import org.springframework.http.HttpStatus;

/**
 * The framework's default join rule, selected by {@code collab3d.session.join.mode}
 * ({@link JoinMode}).
 *
 * <p>It exists so an application does not have to write Java to change who may enter:
 * chess wants {@code code}, the editor wants {@code friend}, a demo wants {@code open}.
 * With {@code FRIEND} it delegates to {@link HostFriendJoinPolicy}, so the default is the
 * pre-refactor rule by construction — same status codes, same codes, same messages.
 *
 * <p>The host always enters their own room (and an ended room takes nobody, whatever the
 * mode). Proving the code is the service's job: this policy only requires that one was
 * presented, because {@link SessionContext} deliberately carries no room secret.
 */
public class ConfigurableJoinPolicy implements SessionJoinPolicy {

    private final JoinMode mode;
    private final List<Long> allowedUserIds;
    private final SessionJoinPolicy friendRule;

    public ConfigurableJoinPolicy(JoinMode mode, List<Long> allowedUserIds, UserRepository userRepository) {
        this.mode = Objects.requireNonNull(mode, "join mode");
        this.allowedUserIds = allowedUserIds == null ? List.of() : List.copyOf(allowedUserIds);
        this.friendRule = new HostFriendJoinPolicy(userRepository);
    }

    @Override
    public JoinDecision decide(SessionContext ctx, Actor joiner, JoinRequest request) {
        // An ended room takes nobody, not even the host, in every mode.
        if (ctx.status() == SessionStatus.ENDED) {
            return JoinDecision.deny(HttpStatus.CONFLICT, "SESSION_ENDED",
                    "Sessão encerrada: " + ctx.sessionId());
        }

        if (ctx.isHost(joiner.userId())) {
            return JoinDecision.allow();
        }

        return switch (mode) {
            case FRIEND -> friendRule.decide(ctx, joiner, request);
            case CODE -> presentedCode(request)
                    ? JoinDecision.allow()
                    : JoinDecision.deny(HttpStatus.FORBIDDEN, "CODE_REQUIRED",
                            "Esta sessão exige o código de entrada");
            case OPEN -> JoinDecision.allow();
            case ALLOWLIST -> allowedUserIds.contains(joiner.userId())
                    ? JoinDecision.allow()
                    : JoinDecision.deny(HttpStatus.FORBIDDEN, "NOT_ALLOWED",
                            "Usuário fora da lista de permitidos desta sessão");
        };
    }

    private boolean presentedCode(JoinRequest request) {
        return request != null && request.codeUsed() != null && !request.codeUsed().isBlank();
    }
}
