package dev.collab3d.controller.rest;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import dev.collab3d.service.mail.EmailService;
import dev.collab3d.service.user.UserService;
import dev.support.LegacyIdentityConfiguration;
import com.jayway.jsonpath.JsonPath;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Regression test for the friendship list endpoints with {@code open-in-view=false}
 * (the production setting of the apps). Without a transaction spanning the request,
 * reading the lazy {@code friendList} or the lazy sender/receiver of a friend request
 * after the service returns used to fail with {@code LazyInitializationException} (500).
 *
 * <p>Deliberately NOT {@code @Transactional}: the test must go through the same
 * connection/session lifecycle as a real HTTP request.
 */
@SpringBootTest(properties = "spring.jpa.open-in-view=false")
@AutoConfigureMockMvc
@Import(LegacyIdentityConfiguration.class)
@WithMockUser
class FriendListLazyLoadingTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserService userService;

    @MockitoBean
    private EmailService emailService;

    private final List<Long> created = new ArrayList<>();

    private Long register(String prefix) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String nickname = prefix + "_" + suffix;
        Long id = userService.register(nickname, nickname + "@example.com", "senha123").getId();
        created.add(id);
        return id;
    }

    @AfterEach
    void cleanup() {
        for (Long id : created) {
            try {
                userService.delete(id);
            } catch (RuntimeException ignored) {
                // Best-effort cleanup; the assertions were already evaluated.
            }
        }
    }

    @Test
    @WithMockUser
    void pendingSentAndFriendsListsWorkWithoutOpenSessionInView() throws Exception {
        Long sender = register("ana");
        Long receiver = register("bruno");

        var createdResponse = mockMvc.perform(post("/users/" + sender + "/friend-requests").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"receiverId\":" + receiver + "}"))
                .andExpect(status().isCreated())
                .andReturn();
        long requestId = ((Number) JsonPath.read(createdResponse.getResponse().getContentAsString(), "$.id")).longValue();

        // Pending received: sender data must be readable after the service transaction ends.
        mockMvc.perform(get("/users/" + receiver + "/friend-requests"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(requestId))
                .andExpect(jsonPath("$[0].senderId").value(sender.intValue()))
                .andExpect(jsonPath("$[0].senderNickname").isNotEmpty())
                .andExpect(jsonPath("$[0].receiverId").value(receiver.intValue()))
                .andExpect(jsonPath("$[0].receiverNickname").isNotEmpty());

        // Pending sent: receiver data must be readable too.
        mockMvc.perform(get("/users/" + sender + "/friend-requests/sent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].receiverId").value(receiver.intValue()))
                .andExpect(jsonPath("$[0].receiverNickname").isNotEmpty());

        mockMvc.perform(post("/users/" + receiver + "/friend-requests/" + requestId + "/accept").with(csrf()))
                .andExpect(status().isOk());

        // Confirmed friends list: the lazy N:N collection must be loaded inside the service.
        mockMvc.perform(get("/users/" + sender + "/friends"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(receiver.intValue()));

        mockMvc.perform(get("/users/" + receiver + "/friends"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(sender.intValue()));
    }
}
