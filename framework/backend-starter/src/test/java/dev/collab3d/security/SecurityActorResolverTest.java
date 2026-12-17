package dev.collab3d.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import dev.collab3d.service.mail.EmailService;
import dev.collab3d.model.Role;
import dev.collab3d.model.User;
import dev.collab3d.spi.Actor;
import dev.collab3d.service.user.UserService;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * Characterization of the production {@link SecurityActorResolver} fallback: a principal
 * that is not {@link AppUserDetails} is mapped by username (e-mail). An unknown user is
 * treated as unauthenticated — same exception and the same HTTP 401 the API always
 * returned. The fallback must survive the refactor that replaces the repository with a
 * service call.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
class SecurityActorResolverTest {

    @Autowired
    private SecurityActorResolver resolver;

    @Autowired
    private UserService userService;

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private EmailService emailService;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void unknownUsernamePrincipalThrowsAuthenticationCredentialsNotFound() {
        SecurityContextHolder.getContext().setAuthentication(plainPrincipal("ghost@example.com"));

        assertThatThrownBy(() -> resolver.current())
                .isInstanceOf(AuthenticationCredentialsNotFoundException.class);
    }

    @Test
    void knownUsernamePrincipalIsMappedToItsActor() {
        User user = userService.register("fallback", "fallback@example.com", "senha123");
        userService.confirmEmail(user.getId());
        SecurityContextHolder.getContext().setAuthentication(plainPrincipal("fallback@example.com"));

        Actor actor = resolver.current();

        assertThat(actor.userId()).isEqualTo(user.getId());
        assertThat(actor.nickname()).isEqualTo("fallback");
        assertThat(actor.role()).isEqualTo(Role.USER);
    }

    @Test
    void unknownUsernamePrincipalGets401FromRest() throws Exception {
        mockMvc.perform(get("/sessions/open/me").with(authentication(plainPrincipal("ghost@example.com"))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Sign in to continue."));
    }

    private UsernamePasswordAuthenticationToken plainPrincipal(String username) {
        return new UsernamePasswordAuthenticationToken(
                username, null, List.of(new SimpleGrantedAuthority("ROLE_USER")));
    }
}
