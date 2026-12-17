package com.grupo03.interior;

import static org.assertj.core.api.Assertions.assertThat;

import dev.collab3d.service.sync.OperationKindRegistry;
import dev.collab3d.spi.OperationAdmissionPolicy;
import dev.collab3d.spi.SessionStateReducer;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * The backend gate from the application side: the context boots on the framework's
 * auto-configuration and the app's own kinds and policies are what arrives in the
 * framework registries.
 */
@SpringBootTest(properties = {
        "spring.docker.compose.skip.in-tests=false",
        "spring.docker.compose.file=../../../compose.yaml"
})
class InteriorDesignApplicationTests {

    @Autowired
    private OperationKindRegistry operationKinds;

    @Autowired
    private List<OperationAdmissionPolicy> admissionPolicies;

    @Autowired
    private List<SessionStateReducer<?>> reducers;

    @Test
    void contextLoadsWithTheInteriorOperationKinds() {
        assertThat(operationKinds.kinds())
                .containsExactly("add_item", "remove_item", "set_finish", "set_room", "set_transform");
    }

    @Test
    void theAppContributesItsAdmissionPolicyAndReducer() {
        assertThat(admissionPolicies)
                .anyMatch(policy -> policy.supports("interior") && !policy.supports("design"));
        assertThat(reducers).isNotEmpty();
    }
}
