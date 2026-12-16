package dev.collab3d.api;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static org.assertj.core.api.Assertions.assertThat;

import com.tngtech.archunit.base.DescribedPredicate;
import com.tngtech.archunit.core.domain.JavaClass;
import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import dev.collab3d.autoconfigure.Collab3dProperties;
import dev.collab3d.dto.UserDto;
import dev.collab3d.repository.UserRepository;
import dev.collab3d.security.SecurityActorResolver;
import dev.collab3d.session.SessionServiceImpl;
import dev.collab3d.spi.SessionLifecycleListener;
import dev.collab3d.user.UserServiceImpl;
import dev.collab3d.ws.SessionSocketHandler;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Disabled;
import org.junit.jupiter.api.Test;

/**
 * Layer rules: controller -> service -> repository, with the allowed edges of the refactor
 * plan locked in by executable tests instead of review.
 *
 * <p>Each rule is enabled in the commit where it starts to pass. Rules marked
 * {@code @Disabled} still describe a forbidden edge that exists today; they are activated
 * when the classes that violate them move to their target package or stop importing the
 * forbidden layer.
 *
 * <p>While step 3 (the package moves) is in progress, the package lists contain both the
 * target names ({@code dev.collab3d.controller..}) and the current names
 * ({@code dev.collab3d.api..}, {@code dev.collab3d.ws..}, ...). Old names are removed from
 * the lists as soon as their packages no longer exist.
 */
class ControllerLayeringTest {

    private static final String CONTROLLER = "dev.collab3d.controller";
    private static final String SERVICE = "dev.collab3d.service";
    private static final String REPOSITORY = "dev.collab3d.repository";
    private static final String MODEL = "dev.collab3d.model";
    private static final String DTO = "dev.collab3d.dto";
    private static final String SPI = "dev.collab3d.spi";
    private static final String SECURITY = "dev.collab3d.security";
    private static final String CONFIG = "dev.collab3d.config";

    // Current packages until step 3 moves them.
    private static final String API = "dev.collab3d.api";
    private static final String WS = "dev.collab3d.ws";
    private static final String SESSION = "dev.collab3d.session";
    private static final String SEQUENCER = "dev.collab3d.sequencer";
    private static final String USER = "dev.collab3d.user";
    private static final String MAIL = "dev.collab3d.mail";
    private static final String AUTOCONFIGURE = "dev.collab3d.autoconfigure";

    private static final String CONFIG_PROPERTIES = "dev.collab3d.config.Collab3dProperties";
    private static final String LEGACY_CONFIG_PROPERTIES = "dev.collab3d.autoconfigure.Collab3dProperties";

    /** Everything in the application, without the test classes (they live in the same packages). */
    private static JavaClasses classes;

    @BeforeAll
    static void importClasses() {
        classes = new ClassFileImporter()
                .withImportOption(new ImportOption.DoNotIncludeTests())
                .importPackages("dev.collab3d");
    }

    @Test
    void adaptersDoNotDependOnRepositories() {
        noClasses()
                .that().resideInAnyPackage(controllerPackages())
                .should().dependOnClassesThat(IN_REPOSITORY)
                .because("the adapters talk to services; persistence belongs to the service layer")
                .check(classes);
    }

    @Test
    void adaptersOnlyReadThePropertiesFromConfig() {
        noClasses()
                .that().resideInAnyPackage(controllerPackages())
                .should().dependOnClassesThat(forbiddenConfigDependency())
                .because("controller may read Collab3dProperties, not the rest of config")
                .check(classes);
    }

    @Disabled("service -> controller: OperationAppender imports ws.OperationValidator until step 3 moves it to service.sync")
    @Test
    void servicesDoNotDependOnAdapters() {
        noClasses()
                .that().resideInAnyPackage(servicePackages())
                .should().dependOnClassesThat(inPackages(CONTROLLER, API, WS))
                .because("services never import controllers or WebSocket adapters")
                .check(classes);
    }

    @Test
    void servicesDoNotDependOnSecurity() {
        noClasses()
                .that().resideInAnyPackage(servicePackages())
                .should().dependOnClassesThat(inPackages(SECURITY))
                .because("security may use services; services never depend on security")
                .check(classes);
    }

    @Test
    void servicesOnlyReadThePropertiesFromConfig() {
        noClasses()
                .that().resideInAnyPackage(servicePackages())
                .should().dependOnClassesThat(forbiddenConfigDependency())
                .because("service may read Collab3dProperties, not the rest of config")
                .check(classes);
    }

    @Test
    void repositoriesOnlyDependOnTheModel() {
        noClasses()
                .that().resideInAnyPackage(REPOSITORY + "..")
                .should().dependOnClassesThat(inDevCollab3dOutside(REPOSITORY, MODEL))
                .because("a repository only knows its entities")
                .check(classes);
    }

    @Disabled("security -> repository: SecurityActorResolver and UserDetailsServiceImpl use UserRepository until step 3 routes them through a service")
    @Test
    void securityOnlyDependsOnServiceModelAndSpi() {
        noClasses()
                .that().resideInAnyPackage(SECURITY + "..")
                .should().dependOnClassesThat(inDevCollab3dOutside(SECURITY, SERVICE, MODEL, SPI))
                .because("security resolves the actor through a service, never a repository")
                .check(classes);
    }

    @Test
    void dtoOnlyDependsOnTheModel() {
        noClasses()
                .that().resideInAnyPackage(DTO + "..")
                .should().dependOnClassesThat(inDevCollab3dOutside(DTO, MODEL))
                .because("JSON contracts only carry model data")
                .check(classes);
    }

    @Disabled("spi -> repository: ConfigurableJoinPolicy and HostFriendJoinPolicy use UserRepository until step 3 introduces the FriendshipQuery port")
    @Test
    void spiDoesNotDependOnRepositoriesOrAdapters() {
        noClasses()
                .that().resideInAnyPackage(SPI + "..")
                .should().dependOnClassesThat(inPackages(REPOSITORY, CONTROLLER, API, WS))
                .because("spi is the extension point; it never depends on adapters or persistence")
                .check(classes);
    }

    @Disabled("spi -> service: SessionLifecycleListener imports the room events until step 3 moves them to spi")
    @Test
    void spiDoesNotDependOnServices() {
        noClasses()
                .that().resideInAnyPackage(SPI + "..")
                .should().dependOnClassesThat(inPackages(SERVICE, SESSION, SEQUENCER, USER, MAIL))
                .because("services depend on spi; spi must not depend on services")
                .check(classes);
    }

    /**
     * Guards the rules above against a silent no-op: if the import ever stops seeing the
     * layer packages (a rename, a packaging change), the rules would pass for the wrong reason.
     */
    @Test
    void theRuleActuallySeesTheLayerPackages() {
        List<String> names = new ArrayList<>();
        for (JavaClass javaClass : classes) {
            names.add(javaClass.getName());
        }

        assertThat(names).contains(
                UserController.class.getName(),
                SessionController.class.getName(),
                AuthController.class.getName(),
                SessionSocketHandler.class.getName(),
                SessionServiceImpl.class.getName(),
                UserServiceImpl.class.getName(),
                UserRepository.class.getName(),
                SessionLifecycleListener.class.getName(),
                SecurityActorResolver.class.getName(),
                UserDto.class.getName(),
                Collab3dProperties.class.getName());
    }

    private static String[] controllerPackages() {
        return packages(CONTROLLER, API, WS);
    }

    private static String[] servicePackages() {
        return packages(SERVICE, SESSION, SEQUENCER, USER, MAIL);
    }

    private static String[] packages(String... bases) {
        String[] patterns = new String[bases.length];
        for (int i = 0; i < bases.length; i++) {
            patterns[i] = bases[i] + "..";
        }
        return patterns;
    }

    private static boolean inPackage(JavaClass javaClass, String base) {
        String pkg = javaClass.getPackageName();
        return pkg.equals(base) || pkg.startsWith(base + ".");
    }

    private static DescribedPredicate<JavaClass> inPackages(String... bases) {
        return new DescribedPredicate<>("classes in " + String.join(", ", bases)) {
            @Override
            public boolean test(JavaClass javaClass) {
                for (String base : bases) {
                    if (inPackage(javaClass, base)) {
                        return true;
                    }
                }
                return false;
            }
        };
    }

    private static DescribedPredicate<JavaClass> inDevCollab3dOutside(String... allowedBases) {
        return new DescribedPredicate<>("dev.collab3d classes outside " + String.join(", ", allowedBases)) {
            @Override
            public boolean test(JavaClass javaClass) {
                if (!inPackage(javaClass, "dev.collab3d")) {
                    return false;
                }
                for (String allowed : allowedBases) {
                    if (inPackage(javaClass, allowed)) {
                        return false;
                    }
                }
                return true;
            }
        };
    }

    /**
     * Any config dependency except the properties record. Covers the current
     * {@code autoconfigure} package until step 3 moves it to {@code config}.
     */
    private static DescribedPredicate<JavaClass> forbiddenConfigDependency() {
        return new DescribedPredicate<>("config classes other than Collab3dProperties") {
            @Override
            public boolean test(JavaClass javaClass) {
                boolean inConfig = inPackage(javaClass, CONFIG) || inPackage(javaClass, AUTOCONFIGURE);
                if (!inConfig) {
                    return false;
                }
                return !isPropertiesOrNested(javaClass, CONFIG_PROPERTIES)
                        && !isPropertiesOrNested(javaClass, LEGACY_CONFIG_PROPERTIES);
            }
        };
    }

    /** The properties record itself or one of its nested records (Sync, Snapshot, Ws, ...). */
    private static boolean isPropertiesOrNested(JavaClass javaClass, String outerName) {
        return javaClass.getName().equals(outerName) || javaClass.getName().startsWith(outerName + "$");
    }

    private static final DescribedPredicate<JavaClass> IN_REPOSITORY = inPackages(REPOSITORY);
}
