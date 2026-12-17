# BlenderPDS → `collab3d`

Editor 3D colaborativo em navegador (React + three.js) sobre um framework de colaboração
(`collab3d`) e um backend Spring Boot. É o projeto da disciplina **Projeto Detalhado de
Software — Grupo 03**.

O repositório é um monorepo com dois lados:

| Lado | Onde | O quê |
|---|---|---|
| Backend | `framework/backend-starter` + `apps/design-editor/backend` + `apps/chess/backend` | Framework (`dev.collab3d:collab3d-spring-boot-starter`) e as duas aplicações |
| Frontend | `framework/core` + `framework/react-kit` + `apps/*/web` | Framework de colaboração 3D, componentes React e os apps |

## Requisitos

- **Docker** rodando (o `compose.yaml` da raiz sobe Postgres 16 e Mailpit).
- **Java 21** (`java -version`; se você usa `JAVA_HOME`, aponte para o JDK 21).
- **Node.js** `^20.19.0` ou `>=22.12.0` (`node -v`), com o npm que vem junto (**npm 7 ou
  mais novo**) — os comandos usam workspaces (`-w`), e o npm 6 não os conhece.
- Confira os dois antes de qualquer coisa: `node -v && npm -v` (esperado, por exemplo,
  `v24.21.0` e `11.x`).
- Com **nvm**: `nvm use 24` no terminal onde você vai rodar os comandos.

> **Node 14/npm 6 é o erro mais comum aqui.** Com ele, `npm run dev -w chess-web` falha com
> `npm ERR! missing script: dev`: o `-w` é ignorado e o npm procura `dev` no `package.json`
> da raiz, que não tem esse script. Rode `nvm use 24` e repita. Para não precisar repetir em
> cada terminal novo: `nvm alias default 24`.

## Rodando o projeto

Há **dois apps** sobre o mesmo framework, cada um com seu backend e seu frontend:

| App | Backend (API + WebSocket) | Frontend (Vite) | Workspace npm |
|---|---|---|---|
| Editor 3D | `http://localhost:8080` | `http://localhost:5173` | `blenderpds` |
| Xadrez | `http://localhost:8081` | `http://localhost:5174` | `chess-web` |

Você pode rodar um, o outro, ou os dois ao mesmo tempo (cada backend numa porta). Os dois
usam o **mesmo Postgres** do `compose.yaml`.

### 1. Defina a senha do Postgres (uma vez)

O Compose não tem senha embutida: ela vem de `POSTGRES_PASSWORD`.

```bash
cp .env.example .env
# edite .env e defina POSTGRES_PASSWORD=... (qualquer senha local)
```

Sem essa variável o Compose recusa subir (`POSTGRES_PASSWORD is required`) — é intencional.
O `.env` é ignorado pelo git; o `.env.example` é versionado.

### 2. Instale as dependências do frontend (uma vez)

```bash
node -v && npm -v  # confirme Node 20.19+/22.12+ e npm 7+ antes de instalar
npm install        # na raiz: instala todos os workspaces
```

### 3. Instale o framework no Maven local (uma vez, e de novo após mexer no framework)

```bash
./mvnw -q -DskipTests install -pl framework/backend-starter -am
```

Os apps dependem de `dev.collab3d:collab3d-spring-boot-starter`; sem esse passo o
`spring-boot:run` falha com *"Could not resolve dependencies"*.

### 4. Suba o backend do app que você quer usar

Abra um terminal e deixe rodando:

```bash
# Editor 3D — API em http://localhost:8080
./mvnw -pl apps/design-editor/backend spring-boot:run

# Xadrez — API em http://localhost:8081
./mvnw -pl apps/chess/backend spring-boot:run
```

Na primeira subida o **Spring Boot Docker Compose** inicia o Postgres e o Mailpit sozinho;
não é preciso `docker compose up`. (Se preferir subir na mão, `docker compose up -d` também
funciona.) O banco fica no volume `blenderpds-data`.

> Os dois backends podem rodar juntos (portas diferentes), mas o **editor** está com
> `spring.jpa.hibernate.ddl-auto=create-drop`: cada subida dele recria o schema. Para testar
> o xadrez, prefira deixar só o backend do xadrez no ar.

### 5. Suba o frontend (outro terminal)

```bash
# Editor 3D — http://localhost:5173
npm run dev -w blenderpds

# Xadrez — http://localhost:5174
npm run dev -w chess-web
```

Cada Vite faz proxy de `/api` e `/ws` para o backend correspondente (editor → `8080`,
xadrez → `8081`; dá para sobrescrever com `BACKEND_URL` / `CHESS_BACKEND_URL`). O navegador
enxerga uma origem só, e é isso que mantém o cookie de sessão válido também no upgrade do
WebSocket.

**Resumo:** um terminal com o backend, outro com o frontend, depois abra a URL do Vite.

### 6. Primeiro acesso

**Editor 3D**

1. Abra `http://localhost:5173` e crie a conta na tela de cadastro.
2. O login só libera depois da confirmação de e-mail: abra o Mailpit em
   `http://localhost:8025`, clique no link e volte ao app.
3. O modo **Offline** do lobby abre o editor sem sessão (as edições ficam só naquele navegador).

**Xadrez**

1. Abra `http://localhost:5174` e entre (ou crie a conta e confirme no Mailpit).
2. Quem cria a partida joga de **brancas** e recebe um código de sala.
3. O outro jogador entra com esse código e joga de **negras**. Para testar sozinho, use uma
   janela anônima (ou outro navegador) com uma segunda conta: a partida exige dois usuários.
4. A partida termina por xeque-mate, afogamento ou desistência; o resultado é derivado do log.

### Parar e limpar

`Ctrl+C` nos dois terminais encerra backend e frontend. Para apagar o banco e começar do zero:

```bash
docker compose down -v        # cuidado: apaga o volume blenderpds-data
```

### Se algo der errado

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| `POSTGRES_PASSWORD is required` | `.env` ausente ou sem a variável | refaça o passo 1 |
| `Could not resolve dependencies ... collab3d-spring-boot-starter` | framework não instalado no `~/.m2` | rode o passo 3 |
| `npm ERR! missing script: dev` ao rodar `npm run dev -w ...` | Node 14/npm 6: sem workspaces, o `-w` é ignorado e o script é procurado na raiz | `nvm use 24` no mesmo terminal; confirme com `node -v` (v24) e `npm -v` (11.x) |
| `sh: 1: vite: not found` ao subir o Vite | o `npm install` anterior rodou no npm 6 e instalou só as dependências da raiz | `nvm use 24 && npm install` de novo (as dependências dos workspaces entram na hora) |
| `npm install` ou `tsc` falhando com sintaxe estranha | Node antigo | `node -v` precisa ser `^20.19` ou `>=22.12` |
| `Port 8080 is already in use` / `Port 5173 ...` | outro processo na porta | encerre-o ou rode o Vite com `--port 5175` |
| Cadastro feito, login recusado | e-mail não confirmado | abra o Mailpit em `http://localhost:8025` |
| Xadrez não encontra a sala | código errado ou sala encerrada | copie o código exibido ao host; partida encerrada não aceita ninguém |

## Estrutura

```text
.
├── framework/
│   ├── backend-starter/     # framework Java: usuários, salas, WS, sequenciador, SPI
│   ├── core/                # @collab3d/core: CRDT, sync, presença, cena, createCollabApp
│   └── react-kit/           # @collab3d/react-kit: lobby, social, chat, toast
├── apps/
│   ├── design-editor/
│   │   ├── backend/         # aplicação Spring Boot + os kinds do editor (porta 8080)
│   │   └── web/             # app React/three.js (workspace npm `blenderpds`, porta 5173)
│   └── chess/               # instância 2: xadrez autoritativo (app-type=chess)
│       ├── backend/         # backend Spring Boot + admissão/reducer do tabuleiro (8081)
│       └── web/             # app React/three do tabuleiro (workspace npm `chess-web`, 5174)
├── contracts/design-editor/ # casos de contrato de kind (JUnit + Vitest)
├── docs/                    # arquitetura versionada, notas de refatoração, protocolo, UML
└── compose.yaml             # Postgres + Mailpit
```

## Build e testes

Frontend (da raiz):

```bash
npm run build -w @collab3d/core
npm run build -w @collab3d/react-kit
npm run build -w blenderpds
npm run build -w chess-web         # ou: npm run typecheck -w chess-web
npm test -w @collab3d/core
npm test -w blenderpds
npm run check-boundaries          # framework não importa apps (madge)
```

Backend (da raiz, com Docker ativo):

```bash
./mvnw test                                     # suíte inteira
./mvnw -pl apps/chess/backend -am test          # só o backend do xadrez
```

## API e protocolo

O REST cobre autenticação (`/auth/*`), usuários (`/users`), amizades
(`/users/{id}/friend-requests`, `/users/{id}/friends`) e salas (`/sessions` e as rotas de
entrada/saída/participantes). As mutações exigem o token de `GET /auth/csrf`.

As operações colaborativas **não** passam pelo REST: vão como JSON pelo WebSocket em
`/ws/sessions/{id}`. O servidor valida, ordena (`seq`) e guarda; a convergência é do CRDT do
cliente. Detalhes em [`docs/ws-protocol.md`](docs/ws-protocol.md).

## Documentação

- [`docs/architecture/README.md`](docs/architecture/README.md) — histórico versionado de arquitetura
  (o snapshot vigente é o último marcado como VIGENTE).
- [`docs/ws-protocol.md`](docs/ws-protocol.md) — protocolo WebSocket, códigos de erro e limites.
- [`docs/refactor-notes.md`](docs/refactor-notes.md) — decisões, divergências e dívidas por fase.
- [`docs/new-app-guide.md`](docs/new-app-guide.md) — como criar outra aplicação sobre o framework.

## Limitações conhecidas

- O registro de conexões WebSocket é em memória: uma instância. Escala horizontal exige broker
  (`SessionBroadcaster` é a SPI, a implementação distribuída está fora do escopo).
- A presença é efêmera e não tem heartbeat; quem cai é removido pelo fechamento da conexão.
- A importação `.obj` local continua no app; a versão colaborativa usa `set_mesh` com o limite
  `design.max-mesh-bytes`.
