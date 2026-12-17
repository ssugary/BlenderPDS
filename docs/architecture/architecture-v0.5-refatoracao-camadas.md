# Arquitetura v0.5 — refatoração em camadas

- **Branch:** `feat/architecture_refactor`
- **Base:** `feature/chess_impl` (`4de5475`)
- **Data:** 2026-12-16
- **Escopo:** reorganizar o `framework/backend-starter` em camadas (controller → service →
  repository) sem mudar rotas REST, mensagens WebSocket, envelope, migrações Flyway,
  propriedades `collab3d.*` nem schema.

## 1. Visão geral

O produto continua com duas aplicações sobre o mesmo framework:

- **design-editor** (`apps/design-editor`): editor 3D colaborativo, backend na porta 8080,
  frontend em `apps/design-editor/web`.
- **chess** (`apps/chess`): xadrez colaborativo, backend na porta 8081, frontend em
  `apps/chess/web`.

O framework é `framework/backend-starter` (Java/Spring Boot) + `framework/core` e
`framework/react-kit` (TypeScript). O starter não conhece kinds de domínio: cada app
registra os seus validadores de operação e políticas.

## 2. Camadas do backend

```
controller/rest        -> service -> repository -> model
controller/websocket   -> service -> repository -> model
security               -> service -> model/spi
service                -> repository/model/spi
repository             -> model
spi                    -> sem controller/repository/service
config                 -> wiring, propriedades e segurança
```

- `controller/rest`: `AuthController`, `SessionController`, `UserController`,
  `ApiExceptionHandler`.
- `controller/websocket`: `SessionSocketHandler`, handlers de frame
  (`SyncHelloHandler`, `SyncOpsHandler`, `PresenceRelayHandler`, `ChatRelayHandler`,
  `SnapshotHandler`), `SessionHandshakeInterceptor`, `SessionConnectionRegistry`,
  `SessionConnection`, `MessageCatalog`, `WsFrames`, `FrameBatcher`,
  `InMemorySessionBroadcaster`, `TokenBucketRateLimitPolicy`, `ProtocolLimits`.
- `service/session`: `SessionService`/`SessionServiceImpl`, `SessionContextFactory`,
  `SessionStateStore`, `SessionLifecycleDispatcher`, `SessionOperationInput`.
- `service/sync`: `OperationAppender`, `OperationSequencer`, `OperationValidator`,
  `OperationKindRegistry`.
- `service/user`: `UserService`/`UserServiceImpl`, `UserFriendshipQuery`.
- `service/auth`: `AuthService`/`AuthServiceImpl`.
- `service/mail`: `EmailService`/`EmailServiceImpl`.
- `security`: `ActorResolver`/`SecurityActorResolver`, `UserDetailsService`/
  `UserDetailsServiceImpl`, `AppUserDetails`, `Authz`.
- `config`: `Collab3dAutoConfiguration`, `Collab3dProperties`, `SecurityConfig`,
  `WebSocketConfig`, `JpaAuditingConfig`.
- `spi` e `spi/defaults`: contratos e políticas padrão, sem dependência de controller,
  repository ou service.

## 3. Contratos preservados

- **REST:** as 33 anotações de rota dos controllers são as mesmas da base
  `feature/chess_impl`; os 11 `@PreAuthorize("@authz.isSelf(#id)")` também.
- **WebSocket:** os 5 tipos de frame de cliente (`sync_hello`, `sync_ops`, `presence`,
  `chat`, `scene_snapshot`) e os frames de servidor (`sync_snapshot`, `sync_ops`,
  `sync_ack`, `session_roster`, `presence`, `chat`, `error`) não mudaram. Ver
  `docs/ws-protocol.md`.
- **Flyway:** `V1__baseline.sql`, `V2__session_app_type.sql` e
  `V3__snapshot_rehydration.sql` são idênticas à base.
- **Propriedades:** os prefixos e defaults de `collab3d.*` em `Collab3dProperties` não
  mudaram; só o pacote da classe mudou.
- **Envelope de operação e schema:** inalterados.

## 4. Injeção e substituição de beans

- `Collab3dAutoConfiguration` faz `@ComponentScan("dev.collab3d")` excluindo apenas a
  própria classe; registra `Collab3dProperties` por `@EnableConfigurationProperties`.
- Beans padrão usam `@ConditionalOnMissingBean`: `FriendshipQuery`,
  `OperationAdmissionPolicy`, `SnapshotPolicy`, `SessionCapacityPolicy`,
  `SessionJoinPolicy`, `SessionVisibilityPolicy`.
- `FriendshipQuery` é a porta de amizade do SPI. O padrão é `UserFriendshipQuery`
  (repository). Uma aplicação substitui o bean declarando o seu próprio `FriendshipQuery`;
  `FriendshipQueryOverrideTest` cobre isso.

## 5. Testes e gates (estado atual)

- `./mvnw verify`: BUILD SUCCESS — starter 201, design-editor 10, chess 25, 0 skipped.
- `npm test`: design-editor web 52, core 25.
- `npm run build`: ok.
- `npm run check-boundaries`: ok.
- `bash scripts/check-no-domain-kinds.sh`: ok.
- E2E real com as duas apps (`spring-boot:run`): cadastro + confirmação pelo Mailpit +
  login com CSRF, amizade/código, criar/entrar em sala, dois WebSockets, edição/lances,
  presença, chat, snapshot (salvar via `scene_snapshot`, recuperar via
  `GET /sessions/{id}/state` e receber `sync_snapshot` na reconexão), reconexão com
  catch-up e `RATE_LIMITED` no design-editor.

## 6. Dívidas técnicas

1. **Prioridade alta — corrida no lock de sessão** (`SessionConnectionRegistry.remove`):
   ao remover a última conexão, o lock da sessão é apagado de `sessionLocks`; outra thread
   em `runLocked`/`register` pode criar ou usar outro lock para a mesma sessão.
2. **Erro de snapshot genérico** (`SnapshotHandler`): todo `IllegalArgumentException`
   vira `SNAPSHOT_TOO_LARGE`, inclusive snapshot vazio, app type diferente ou não
   serializável.
3. **`docs/new-app-guide.md` ausente**: o guia não foi criado nesta tarefa. O README e o
   índice de arquitetura ainda apontam para ele; fica registrado como pendência.

## 7. Limitações do que foi verificado

- O E2E foi feito por cliente HTTP/WebSocket em Java, não pela interface WebGL.
- Não foram testados visualmente os frontends, nem fluxos de UI como arrastar objetos,
  timeline, importação `.obj` ou múltiplas abas.
- O rate limit foi verificado no design-editor; no chess o mesmo componente é usado, mas
  não foi disparado um flood específico.

## 8. Decisões de documentação

- `docs/new-app-guide.md` não foi criado (decisão desta tarefa).
- `docs/CHANGELOG.md` registra pacotes movidos, `FriendshipQuery`, a correção de
  `ddl-auto` separada da refatoração e as dívidas acima.

# 9. DELTA EM RELAÇÃO À VERSÃO ANTERIOR

## 9.1 Já existia na base `feature/chess_impl` (não mudou nesta tarefa)

- Aplicação de xadrez (`apps/chess`), com kinds `move`/`resign`, `ChessAdmissionPolicy`,
  `ChessReplayConfiguration` e frontend próprio.
- `ConfigurableJoinPolicy` e `HostFriendJoinPolicy` em `dev.collab3d.spi.defaults`, com
  modos de entrada configuráveis por `collab3d.session.join.mode`. A refatoração trocou a
  dependência delas de `UserRepository` para `FriendshipQuery`, mas as classes e os modos
  já existiam.
- Migrações V1–V3, rotas REST, frames WebSocket, propriedades `collab3d.*`, envelope de
  operação e schema.
- Recursos da v0.4: rate limit, snapshot com checksum/reidratação, `SessionBroadcaster`,
  identidade pelo `SecurityContext`, busca de usuários, `set_mesh` e undo compensatório.

## 9.2 Mudado pela refatoração

- Pacotes reorganizados em camadas (`autoconfigure`/`security`/`ws` -> `config`;
  `api` -> `controller.rest`; `ws`/`ws.handler` -> `controller.websocket`;
  `sequencer`/`ws` -> `service.sync`; `user`/`mail`/`session` -> `service.*`).
- Eventos de ciclo de vida movidos de `dev.collab3d.session` para `dev.collab3d.spi`.
- `FriendshipQuery` criado em `dev.collab3d.spi`; `UserFriendshipQuery` como padrão
  substituível por bean da aplicação (`@ConditionalOnMissingBean`).
- `SecurityActorResolver` e `UserDetailsServiceImpl` passam a usar `UserService`.
- `@Import(JpaAuditingConfig.class)` redundante removido; `JpaAuditingConfig` entra pelo
  scan de `config`.
- Testes ArchUnit de camadas (`ControllerLayeringTest`), `SecurityActorResolverTest` e
  `FriendshipQueryOverrideTest`.
- Refatoração de legibilidade por área (`sync`, `session`, `user`, `REST`, `WebSocket`)
  sem mudar lock, transação ou ordem commit -> avançar estado -> retransmitir.

## 9.3 Mudança separada da refatoração

- `apps/design-editor/backend/src/main/resources/application.properties`:
  `spring.jpa.hibernate.ddl-auto` de `create-drop` para `validate` (commit `1980c6e`).
  Corrige o teste do app que apagava as tabelas e deixava o histórico do Flyway na V3.
  Não é consequência da refatoração em camadas.

## 9.4 O que esta versão NÃO altera

- Rotas REST, códigos de erro, payloads e regras de autorização.
- Mensagens WebSocket, tipos de frame, envelope de operação e códigos de erro.
- Migrações Flyway e schema do banco.
- Propriedades `collab3d.*` e comportamento do xadrez.
- Ordem de lock/transação: lock por sessão em memória, `@Transactional` +
  `findByIdForUpdate` no sequenciador, commit antes de avançar estado e retransmitir.

## 9.5 Evidência dos gates

```
./mvnw verify                 BUILD SUCCESS — starter 201, design-editor 10, chess 25
npm test                      design-editor web 52, core 25
npm run build                 ok
npm run check-boundaries      ok
check-no-domain-kinds.sh      ok
E2E design-editor + chess     ok (inclui snapshot, presença, chat, reconexão e rate limit)
```

## 9.6 Dívidas e pendências

- Corrida no lock de sessão em `SessionConnectionRegistry.remove` (prioridade alta).
- `SnapshotHandler` mapeia todo `IllegalArgumentException` para `SNAPSHOT_TOO_LARGE`.
- `docs/new-app-guide.md` ausente (não criado nesta tarefa).
