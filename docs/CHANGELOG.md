# Changelog do collab3d

O formato segue uma versão por fase do plano (`docs/plano-framework-collab3d-completo.md`).
Cada fase é um marco funcional; mudanças de contrato estão marcadas como **aditivas** ou
**de quebra**.

## App design de interiores colaborativo (`apps/interior-design`)

### Aditivo

- Novo app `apps/interior-design` (backend na porta 8082, web/Vite na 5174) sobre o
  framework, sem mudanças no framework nem nos apps existentes.
- Kinds do domínio `interior`: `add_item`, `set_transform`, `set_finish`, `remove_item`
  (tombstone) e `set_room`, com validadores no servidor e definições no cliente lendo os
  mesmos contratos `contracts/interior-design/*.cases.json`.
- `InteriorAdmissionPolicy`: `set_room` e `add_item` liberados para qualquer participante
  (todo usuário pode redimensionar a sala); `set_transform`/`set_finish` exigem item
  existente e não removido; `remove_item` exige que o item já tenha sido adicionado.
- Catálogo estático (12 móveis e 6 materiais) compartilhado por projeção 3D, planta 2D e
  validação; estado do app com registro fixo `room` e itens LWW por campo.
- Snapshot com `appType=interior` e checksum canônico SHA-256, enviado pelo host a cada
  15 s e ao sair; o cliente restaura com `restoreSnapshot` antes do catch-up.
- Presença via `PresenceChannel` com `{selectedItemId: string | null}` e nickname no
  `siteId`; heartbeat e limpeza ao sair/fechar.
- `apps/interior-design/backend` adicionado como módulo do `pom.xml` da raiz.

## Refatoração em camadas (branch `feat/architecture_refactor`)

Base: `feature/chess_impl` (`4de5475`). O app de xadrez, `ConfigurableJoinPolicy`,
`HostFriendJoinPolicy`, as migrações V1–V3, as rotas REST, os frames WebSocket e as
propriedades `collab3d.*` já existiam nessa base; a refatoração não mudou esses contratos.

### De quebra (código)

- Pacotes movidos (`de -> para`):
  - `dev.collab3d.autoconfigure` -> `dev.collab3d.config` (`Collab3dAutoConfiguration`,
    `Collab3dProperties`, `JpaAuditingConfig`).
  - `dev.collab3d.security.SecurityConfig` -> `dev.collab3d.config`.
  - `dev.collab3d.ws.WebSocketConfig` -> `dev.collab3d.config`.
  - `dev.collab3d.api` -> `dev.collab3d.controller.rest` (`ApiExceptionHandler`,
    `AuthController`, `SessionController`, `UserController`).
  - `dev.collab3d.ws` -> `dev.collab3d.controller.websocket` (todos os componentes
    WebSocket, incluindo `ProtocolLimits` e `TokenBucketRateLimitPolicy`).
  - `dev.collab3d.ws.handler` -> `dev.collab3d.controller.websocket`
    (`ChatRelayHandler`, `PresenceRelayHandler`, `SnapshotHandler`, `SyncHelloHandler`,
    `SyncOpsHandler`).
  - `dev.collab3d.ws.OperationKindRegistry` e `dev.collab3d.ws.OperationValidator` ->
    `dev.collab3d.service.sync`.
  - `dev.collab3d.sequencer.OperationAppender` e
    `dev.collab3d.sequencer.OperationSequencer` -> `dev.collab3d.service.sync`.
  - `dev.collab3d.user.UserService` e `dev.collab3d.user.UserServiceImpl` ->
    `dev.collab3d.service.user`.
  - `dev.collab3d.user.AuthService` e `dev.collab3d.user.AuthServiceImpl` ->
    `dev.collab3d.service.auth`.
  - `dev.collab3d.mail.EmailService` e `dev.collab3d.mail.EmailServiceImpl` ->
    `dev.collab3d.service.mail`.
  - `dev.collab3d.session` -> `dev.collab3d.service.session`
    (`SessionContextFactory`, `SessionLifecycleDispatcher`, `SessionOperationInput`,
    `SessionService`, `SessionServiceImpl`, `SessionStateStore`).
  - `SessionCreatedEvent`, `SessionEndedEvent`, `ParticipantJoinedEvent` e
    `ParticipantLeftEvent` saem de `dev.collab3d.session` para `dev.collab3d.spi`.
  - Testes acompanham os pacotes: `dev.collab3d.api` -> `dev.collab3d.controller.rest`,
    `dev.collab3d.ws` -> `dev.collab3d.controller.websocket`, `dev.collab3d.mail` ->
    `dev.collab3d.service.mail`, `dev.collab3d.session` -> `dev.collab3d.service.session`,
    `dev.collab3d.sequencer` -> `dev.collab3d.service.sync`, `dev.collab3d.user` ->
    `dev.collab3d.service.user`.
- `FriendshipQuery` (`dev.collab3d.spi.FriendshipQuery`, novo):
  `ConfigurableJoinPolicy` e `HostFriendJoinPolicy` (`dev.collab3d.spi.defaults`) trocam o
  argumento do construtor de `UserRepository` para `FriendshipQuery`
  (`boolean areFriends(long ownerId, long friendId)`). Quem só usa o bean padrão
  `SessionJoinPolicy` não muda; quem instancia as classes precisa passar um
  `FriendshipQuery`.
- `SecurityActorResolver` e `UserDetailsServiceImpl` trocam o argumento do construtor de
  `UserRepository` para `UserService` (a busca de usuário por e-mail passa pelo service).
  São beans do framework; quem usa as interfaces `ActorResolver`/`UserDetailsService` não
  muda; quem instancia as classes precisa passar um `UserService`.

### Aditivo

- `FriendshipQuery` em `dev.collab3d.spi`, com implementação padrão
  `UserFriendshipQuery` em `dev.collab3d.service.user` registrada em
  `Collab3dAutoConfiguration` com `@Bean @ConditionalOnMissingBean`. Uma aplicação pode
  substituir o bean padrão declarando o seu próprio `FriendshipQuery`.
- Teste `FriendshipQueryOverrideTest` (com `CustomFriendshipQueryConfiguration` em
  `dev.support`) prova a substituição do bean e o uso pela política de join padrão.
- `ControllerLayeringTest` com 12 regras ArchUnit de camadas; `SecurityActorResolverTest`.
- Refatoração de legibilidade por área (`sync`, `session`, `user`, `REST`, `WebSocket`)
  sem mudança de contrato, de lock ou de transação.

### Correções (mudança separada da refatoração)

- `apps/design-editor/backend/src/main/resources/application.properties`:
  `spring.jpa.hibernate.ddl-auto` muda de `create-drop` para `validate` (commit `1980c6e`).
  Um teste do app apagava as tabelas e deixava o histórico do Flyway na V3. Esta correção
  não faz parte da refatoração em camadas.

### Dívidas registradas

1. **Prioridade alta — corrida no lock de sessão** (`SessionConnectionRegistry.remove`):
   ao remover a última conexão, o método apaga o lock da sessão em `sessionLocks`; outra
   thread em `runLocked`/`register` pode ficar com um lock diferente para a mesma sessão.
2. **Mapeamento de erro do snapshot** (`SnapshotHandler`): todo `IllegalArgumentException`
   vira `SNAPSHOT_TOO_LARGE`, inclusive snapshot vazio, app type diferente ou não
   serializável.
3. **`docs/new-app-guide.md` ausente**: não foi criado nesta tarefa; registrado no snapshot
   de arquitetura v0.5.

## Fase 3 — segurança e débitos críticos

### Aditivo

- `sync_snapshot` no protocolo WebSocket: o servidor manda o snapshot armazenado antes
  das operações posteriores quando a réplica chega sem versão vetorial.
- `detail` opcional no frame `error` (≤200 caracteres, sem stack trace).
- `/sessions/open/me` e `/sessions/friends` (as rotas com `{userId}` continuam por uma
  versão, exigindo que o id seja o do ator).
- `GET /users/search?nickname=&page=&size=`: busca paginada por nickname (mínimo 3
  caracteres), retornando apenas id e nickname.
- Kind `set_mesh` no editor (LWW do buffer de geometria, limitado por
  `design.max-mesh-bytes`), com casos de contrato compartilhados no cliente e no servidor.
- `SnapshotEnvelope` com `schemaVersion`, `baseSeq`, `versionVector` e `checksum`.
- `RateLimitPolicy` (SPI) e `SessionBroadcaster` (SPI) com implementações em memória.
- `DocumentState.toSnapshot()/fromSnapshot()` e `OpLog.seedFromSnapshot()` no core.
- `error{RATE_LIMITED}` para o frame acima do orçamento por conexão/tipo.

### Correções após o fechamento

- **`sync_ops` isento do rate limit**: descartar um frame de operação perderia a edição.
  Rajadas de arraste (120 frames no teste) recebem ack normalmente; o teto continua sendo
  o de bytes por frame.
- **Snapshot periódico do host**: `SyncPolicy.snapshotIntervalMs` (30 s por padrão no host,
  0 no convidado) publica o envelope com checksum canônico; um cliente novo recebe
  `sync_snapshot` + apenas as operações posteriores.

### De quebra

- `hostId` (criar sala), `userId` (join/leave/end) e `?userId=` (WebSocket) deixam de
  ser fonte de identidade. Valores divergentes do usuário autenticado recebem `403`;
  valores coincidentes são ignorados. Clientes novos não enviam mais esses campos.
- `GET /users` deixa de listar todos os usuários (`405`); a busca é o único caminho.
- Perfis e listas de amigos de terceiros não incluem mais e-mail.
- `author` de uma operação é normalizado pelo servidor para o `siteId` do remetente;
  a autoria persistida passa a ser o ator autenticado.
- `scene_snapshot` só aceita o envelope completo; o formato provisório
  `{appType, baseSeq, state}` não é mais armazenado.
- `mesh_edit` e `undo` deixam de existir como tipos de operação; undo é compensatório
  (`Command.undo()` emite `set_transform`/`add_object`/`set_mesh`).

## Fase 2 — extração do core e frontend

- `framework/core` sem kinds de domínio, com registro de operações e mensagens.
- `framework/react-kit` com `createCollabApp`, telas de lobby e presença.
- Contratos de kinds compartilhados (`contracts/design-editor/*.cases.json`).
- Editor colaborativo ponta a ponta, incluindo reconexão e `.obj` local.

## Fase 1 — backend como framework

- `framework/backend-starter` com SPI de sessão, operações, snapshots, políticas de
  entrada e mensagens WebSocket.
- Migrações Flyway V1/V2, Postgres/Mailpit no `compose.yaml`.
- Backend do editor reduzido a configuração + kinds do domínio.

## Fase 0 — linha de base

- Monorepo npm + Maven, scripts de build/teste e verificação de fronteiras.
