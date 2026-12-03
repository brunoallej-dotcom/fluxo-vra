# Implementation waves — Fluxo

> Specs de origem: [`docs/specs/autenticacao-multiusuario.md`](../specs/autenticacao-multiusuario.md)
> (Fase 1, ondas 0–4b), [`docs/specs/identidade-visual.md`](../specs/identidade-visual.md)
> (V1–V5, C1) e [`docs/specs/kanban-comercial.md`](../specs/kanban-comercial.md) (K0–K6).
> Este arquivo é a fonte da verdade do roadmap de ondas; a tabela do
> `NOTES.md` espelha a coluna Status.

## Pré-requisitos sequenciais

Rodam na sessão principal, nesta ordem, antes de qualquer frente paralela.

| Passo | Entrega | Status |
|------|---------|--------|
| S1 | Docs da Fase 1 e config do Claude Code commitados numa branch (as worktrees nascem do último commit) | ✅ |
| S2 | Urgente: cópia local dos dados de produção (só leitura); regras de contenção prontas e testadas, publicadas só com confirmação; backup/PITR decidido pelo dono do projeto | 🟡 |
| S3 | Onda 0 (abaixo) | ✅ |
| S4 | Interfaces congeladas na spec (§9): seletores da tela de login, modo emulador, fixture de usuários de teste | ✅ |
| S5 | Hospedagem: `public/index.html` em `public/`, Firebase Hosting com cabeçalhos de segurança, testes H01–H05, guarda-corpos da `main` ([spec](../specs/hospedagem.md)) — **antes** da frente A, porque muda o caminho do arquivo. No ar em `crm.somosvra.com.br` desde 2026-11-16; resta só apagar a cópia da Hostinger até 2026-11-23 (RH-08) | ✅ |

## Ondas

| Onda | Entrega | Depende de | Paralela com | Status |
|------|---------|------------|--------------|--------|
| 0 | Fundação: tooling Node, Firebase CLI, emuladores, `firestore.rules` de contenção + testes C01–C11, CI | S1 | — | ✅ |
| 1 | Login, gate de sessão, "Sair", "Esqueci minha senha", autosave só com sessão (`public/index.html`) | 0, S4 | 2, 4a | ✅ |
| 2 | Regras do Firestore completas + testes R01–R13 (`firestore.rules`, `tests/rules/`) | 0, S4 | 1, 3, 4a | ✅ (publicada no cutover, 2026-11-18) |
| 3 | Pessoas dinâmicas, rotina por perfil, helper de escrita com auditoria, autosave só com alteração (`public/index.html`) | 1 | 2, 4a | ✅ |
| 4a | Testes E2E E01–E08, escritos antes da implementação (`tests/e2e/`, `docs/how-to/`) | 0, S4 | 1, 2, 3 | ✅ |
| 4b | Integração (E2E verde com 1+2+3+4a) e cutover em produção | 2, 3, 4a | — | ✅ (2026-11-18) |

### Frentes paralelas

Depois de S1–S5, três frentes rodam ao mesmo tempo, cada uma em sua worktree:

| Frente | Ondas | Arquivos (exclusivos) | Executor sugerido |
|---|---|---|---|
| A | 1 → 3 | `public/index.html` | Sessão principal (caminho crítico, arquivo único de 4 800 linhas) + revisão do `code-reviewer` |
| B | 2 | `firestore.rules`, `tests/rules/` | Subagente em worktree + auditoria do `firestore-rules-auditor` |
| C | 4a | `tests/e2e/`, `docs/how-to/` | Subagente em worktree |

- Só a Onda 0 mexe em `package.json`, `package-lock.json`, `firebase.json`,
  `.firebaserc`, `vitest.config.ts`, `playwright.config.ts` e
  `tests/fixtures/`. Se uma frente precisar mudar algum deles, para e pede à
  sessão principal.
- Ordem de merge, um PR por vez: B quando estiver pronta (não muda produção),
  depois C, depois A onda por onda. **Ajuste de 2026-11-17:** C entra antes de
  A (e não por último) para a frente A usar os E2E como alvo (test-first); o
  `test:e2e` não roda no CI até o cutover, então os testes vermelhos não
  bloqueiam a `main`.
- **Executores desde 2026-11-17:** frente A no Codex (pelo usuário, na pasta
  principal, branch `feat/onda-1-login`); frentes B e C com subagentes em
  worktrees, coordenados pela sessão principal do Claude Code.
- Nada que toque produção (MCP do Firebase, `firebase deploy`) roda em subagente.

## Onda 0 — Fundação

- **Objetivo**: deixar o repositório pronto para testar regras e o app contra os
  emuladores, e ter regras de contenção prontas para publicar, sem mexer no
  comportamento do app.
- **Escopo (slices/arquivos)**: `package.json` (devDependencies pinadas:
  `firebase-tools@15.36.0`, `@firebase/rules-unit-testing@6.0.0`,
  `firebase@13.3.0` — só para os testes, o app segue com o SDK 10.12.0 do CDN —,
  `vitest@5.1.0`, `@playwright/test@1.65.1`, `typescript@7.0.2`),
  `package-lock.json`, `firebase.json` (regras + emuladores auth 9099 /
  firestore 8080 / UI 4000; **hosting fica para quando Q2 for respondida**),
  `.firebaserc`, `firestore.rules` com as **regras de contenção** (spec §5.3),
  `tests/rules/containment.test.ts` (C01–C11), `tests/fixtures/users.json`
  (spec §9.3), `vitest.config.ts`, `playwright.config.ts`, `tsconfig.json`,
  `scripts/check-inline-js.mjs`, scripts npm (`check`, `test:rules`,
  `test:e2e`, `serve`), `.github/workflows/ci.yml` (actions pinadas por SHA,
  `permissions: contents: read`, gitleaks + `npm run check` + `npm run
  test:rules`). Os emuladores rodam com `--project demo-fluxo` (nunca tocam a
  produção).
- **Depende de / paralela com**: depende de S1; é a base de todas as outras.
- **Critérios de aceite**:
  - `npm ci` termina sem erro.
  - `npm run check` termina com código 0.
  - `npm run test:rules` termina com código 0 e a saída lista C01–C11 como passou.
  - `git ls-files | grep -E '\.env(\.local)?$|adminsdk|serviceAccount|^backups/'` não retorna nada.
- **Goal command**: `/goal npm ci && npm run check && npm run test:rules terminam com código 0, a saída lista C01 a C11 como passed e nenhum arquivo de segredo ou backup está versionado, stop after 5 tries`

## Onda 1 — Login e gate de sessão

- **Verificação local (2026-11-17)**: concluída na branch `feat/onda-1-login`,
  registrada em commit local, sem publicação. Check estático e 12 seletores da spec verdes;
  roteiro temporário Chromium + emuladores `demo-fluxo` com 11/11 grupos
  aprovados, incluindo recarga, logout entre abas e mobile. Detalhes no diário
  do `NOTES.md`.
- **Objetivo**: ninguém vê nem lê dados sem estar logado com perfil ativo.
- **Escopo (slices/arquivos)**: `public/index.html` — módulo Firebase (importa
  `firebase-auth.js` 10.12.0; modo emulador da spec §9.2), tela de login
  (substitui `whoOverlay`, com os seletores da spec §9.1),
  `onAuthStateChanged`, checagem de `fluxo_users/{uid}`, evento
  `fluxo-session-start`, boot do estado local adiado para depois da sessão,
  "Sair" (menu do usuário + mobile), limpeza de `fluxo_*`, unsubscribes
  guardados em `syncFromFirebase`, `iAmCeo()` negando por padrão, autosave só
  com sessão ativa. Cobre RF-01 a RF-05, RF-07 a RF-09, RF-13, RF-14 e a parte
  "sessão" do RF-16.
- **Depende de / paralela com**: depende da 0 e de S4. Paralela com a 2 e a 4a
  (arquivos disjuntos; contrato e seletores congelados).
- **Critérios de aceite**:
  - `npm run check` termina com código 0.
  - `grep -Ec "fluxo_me['\"]|openWhoPicker|chooseWho" public/index.html` imprime 0
    (chave de identidade exata; `fluxo_meetings` continua sendo o cache de reuniões).
  - Os seletores da spec §9.1 existem no `public/index.html`.
  - Com os emuladores rodando e `index.html?emulator=1`: sem sessão aparece só o
    login; login de CEO mostra o dashboard e a CEO View; login de `staff` não
    mostra a CEO View; "Sair" volta ao login e o `localStorage` fica sem
    chaves `fluxo_*` além do tema (conferido pela skill `verify`).
- **Goal command**: `/goal npm run check termina com código 0, a chave exata fluxo_me e as funções openWhoPicker/chooseWho não existem no index.html e todos os data-testid da spec §9.1 aparecem nele, stop after 6 tries`

## Onda 2 — Regras do Firestore

- **Objetivo**: o banco só aceita membros ativos, com payload válido e rotina
  restrita ao dono.
- **Escopo (slices/arquivos)**: `firestore.rules` (substitui a contenção pela
  versão da spec §5.2), `tests/rules/*.test.ts` com os casos R01–R13 (os testes
  de contenção C01–C11 saem junto com as regras de contenção), seed a partir de
  `tests/fixtures/users.json`.
- **Depende de / paralela com**: depende da 0 e de S4. Paralela com a 1, a 3 e
  a 4a (arquivos disjuntos; o contrato compartilhado está congelado na v1).
- **Critérios de aceite**:
  - `npm run test:rules` termina com código 0 e executa os 13 casos R01–R13.
  - A saída dos testes lista cada ID (R01…R13) como passou.
  - As regras **não** são publicadas nesta onda.
- **Goal command**: `/goal npm run test:rules termina com código 0 e a saída lista R01 a R13 como passed, stop after 8 tries`

## Onda 3 — Pessoas dinâmicas e auditoria

- **Objetivo**: nenhuma pessoa fixa no código; toda gravação registra quem
  gravou; nenhuma aba antiga sobrescreve o trabalho dos outros sem ter mudado nada.
- **Escopo (slices/arquivos)**: `public/index.html` — `PEOPLE` carregado de
  `fluxo_users` (ativos/inativos, ordenação), avatar com cor do perfil ou da
  paleta, `routineKey()`/`loadRoutine()` pelo `routineId` do perfil, `hsWhoKey`
  com nomes dinâmicos, helper `fbWrite` usado por `saveState`, `saveMeetings`,
  `saveRoutine`, `saveClient` e pela migração legada, autosave só com alteração
  local pendente. Cobre RF-06, RF-10, RF-11, RF-12, RF-15 e a parte
  "alteração" do RF-16.
- **Depende de / paralela com**: depende da 1 (precisa da sessão e do perfil).
  Paralela com a 2 e a 4a (arquivos disjuntos). Não é paralela com a 1 porque as
  duas mexem no `public/index.html`.
- **Critérios de aceite**:
  - `npm run check` termina com código 0.
  - `grep -n "'Vinicius'" public/index.html` não retorna nada.
  - `grep -c "setDoc(" public/index.html` retorna 1 (só dentro de `fbWrite`).
  - No emulador, criar uma tarefa gera `fluxo/tasks` com `updatedBy` igual ao uid logado.
- **Goal command**: `/goal npm run check termina com código 0, grep "'Vinicius'" public/index.html não encontra nada e grep -c "setDoc(" public/index.html imprime 1, stop after 6 tries`

## Onda 4a — Testes E2E (test-first)

- **Objetivo**: os fluxos críticos de login descritos na spec viram testes
  executáveis antes da implementação terminar.
- **Escopo (slices/arquivos)**: `tests/e2e/*.spec.ts` (E01–E08, contra os
  emuladores, usando só os seletores da spec §9.1 e a fixture §9.3),
  `docs/how-to/cutover-login.md`, `docs/how-to/adicionar-pessoa.md`.
- **Depende de / paralela com**: depende da 0 e de S4. Paralela com a 1, a 2 e a
  3. Os testes nascem falhando e passam conforme a frente A avança.
- **Critérios de aceite**:
  - `npx playwright test --list` lista os 8 casos E01–E08.
  - Nenhum teste usa seletor fora da spec §9.1.
  - Os dois how-to existem e seguem a ordem do cutover da Onda 4b.
- **Goal command**: `/goal npx playwright test --list lista E01 a E08 e grep -c "data-testid" tests/e2e/*.spec.ts só encontra seletores da spec §9.1, stop after 5 tries`

## Onda 4b — Integração e cutover em produção

- **Objetivo**: provar o fluxo de ponta a ponta e ligar o login em produção sem
  derrubar ninguém.
- **Escopo (slices/arquivos)**: correções de integração entre as frentes;
  passos manuais no console do Firebase, feitos pelo dono do projeto (skill
  `auth-cutover`).
- **Depende de / paralela com**: depende da 2, da 3 e da 4a. Sequencial (envolve produção).
- **Critérios de aceite**:
  - `npm run test:e2e` termina com código 0 e executa E01–E09 (E09 incluído em 2026-11-17).
  - Checklist de cutover concluído **nesta ordem**:
    1. Backup agendado ou PITR ativado no Firestore.
    2. Provedor e-mail/senha ativado; cadastro público desativado; proteção
       contra enumeração de e-mail ativada.
    3. `crm.somosvra.com.br` em "Domínios autorizados" do Auth e já servido
       pelo Firebase Hosting (spec de hospedagem, §4).
    4. 4 contas criadas e 4 documentos `fluxo_users/{uid}` com `active: true`.
    5. `public/index.html` novo publicado e login testado pelas 4 pessoas (as regras de
       contenção já aceitam o formato novo — spec §5.3).
    6. Só então `firestore.rules` completo publicado, a partir da `main` com CI
       verde (`firebase deploy --only firestore:rules --project prod`).
    7. Teste negativo em produção: leitura sem login recebe `permission-denied`.
- **Execução (2026-11-18)**: concluída a partir da `main` `57702c8`. Desvios
  registrados no `NOTES.md` (decisões): passo 1 com cópia local fresca no lugar
  de backup agendado/PITR (indisponíveis no Spark); passo 2 também com política
  de senha (mínimo 10, "exigir"); passo 5 testado pelo Bruno e passo 6 feito
  antes do primeiro acesso dos outros 3, por decisão do usuário. Teste
  negativo: 403 em todas as coleções e na escrita anônima.
- **Goal command**: `/goal npm run test:e2e termina com código 0 e a saída lista E01 a E08 como passed, stop after 8 tries` (os passos de produção são manuais e ficam fora do goal loop)

## Identidade visual VRA (2026-11-18)

> Spec: [`docs/specs/identidade-visual.md`](../specs/identidade-visual.md).
> Branch `feat/brand-colors-logo`, worktree `.claude/worktrees/brand-colors`.
> Spec e ondas pelo manager (Claude Code); execução pelos workers Codex
> (`junin-1`, `junin02`), por pedido do usuário.

| Onda | Entrega | Executor | Depende de | Paralela com | Status |
|------|---------|----------|------------|--------------|--------|
| V1 | Tokens de cor, barra lateral verde, logo nova embutida (`public/index.html`) | Manager (feita antes da divisão de tarefas) | — | — | ✅ |
| V2 | Verificação: E2E E01–E09 e prints claro/escuro, computador/celular | `junin-1` | V1 | V3 | ✅ (9/9, 38 prints) |
| V3 | Revisão independente do diff (contraste RV-07, cor antiga esquecida, regressão) | `junin02` | V1 | V2 | ✅ |
| V4 | Correções dos achados (`junin02`, commit `195da92`), troca para o verde escuro `#1A4A09` a pedido do usuário, PR com CI verde, squash merge | Manager + juninhos | V2, V3 | — | ✅ (PR #20, `07cccfb`) |
| V5 | Publicar o Hosting (`--project prod`) | Usuário confirma | V4 | — | ✅ (2026-11-18, da `07cccfb`) |
| C1 | Correção avulsa: CEO View no celular com os botões de pessoa em grade de 2 colunas (achado anterior à identidade visual) | `junin-1` | — | — | ✅ (PR #22, `7a02b81`, publicado em 2026-11-18) |

## Kanban Comercial (2026-12-03)

> Spec: [`docs/specs/kanban-comercial.md`](../specs/kanban-comercial.md).
> Spec, contrato e ondas pelo manager (Claude Code); execução pelos workers
> Codex, por pedido do usuário, com delegação total do usuário por 8 h
> (2026-12-03, até ~23h). Cada onda numa worktree própria em
> `.claude/worktrees/`, criada pelo manager a partir da `origin/main`.

| Onda | Entrega | Executor | Depende de | Paralela com | Status |
|------|---------|----------|------------|--------------|--------|
| K0 | Fundação: spec, contrato `Deal`/`DealDocument` (v1.1.0), plano, `NOTES.md` | Manager | — | — | ✅ (PR #27) |
| K1 | Regras `fluxo_deals` + testes K01–K08 (`firestore.rules`, `tests/rules/`) | `wk2` (+ `wk3`: casos extras da auditoria) | K0 | K2 | ✅ (PR #29; 37/37; auditoria sem bloqueantes) |
| K2 | Tela Kanban Comercial: navegação, quadro, modal, arrastar, tempo real, sessão (`public/index.html`) | `wk1` | K0 | K1, K3 | ✅ (PR da tela, com as correções da K4) |
| K3 | E2E KE01–KE10, escritos antes da tela (`tests/e2e/comercial.spec.ts`, `tests/e2e/support/`) | `wk2` (+ `wk3`: ajuste do KE05 e do KE09) | K0 | K2 | ✅ (PR #30) |
| K4 | Integração: E2E KE01–KE10 + E01–E09 verdes com K1+K2+K3, auditoria das regras, revisão independente, prints, ajustes pequenos, PRs e squash merge | Manager + `wk1` (correções da tela) + `wk3` (ajustes pequenos) + `wk2` (prints) | K1, K2, K3 | — | ✅ (E2E 19/19) |
| K5 | Publicar em produção: **regras primeiro, depois o Hosting** | Usuário confirma | K4 | — | ✅ (2026-12-03, da `64f3d40`; inclui o quadro sem rolagem horizontal, #32) |
| K6 | Proposta (fora do escopo): oportunidade ganha vira cliente no Health Score | `wk1`, só com OK do usuário | K5 | — | ⏸ |

**Por que este paralelismo é seguro.** K1, K2 e K3 tocam arquivos disjuntos
(`firestore.rules` + `tests/rules/` / `public/index.html` / `tests/e2e/`) e
nenhuma muda interface compartilhada: caminho, formato do documento, seletores
e mensagens estão congelados na spec §9 desde a K0. K3 nasceu da K0 (e não da
K1, como planejado): no test-first os KE falham antes de chegar às regras, e a
integração da K4 junta tudo. Nenhuma onda mexe em `package.json`, `package-lock.json`,
`firebase.json`, `playwright.config.ts`, `vitest.config.ts` nem
`tests/fixtures/`; se precisar, para e pede ao manager.

**Por que este executor.** `wk1` (alto esforço, tarefa que cruza várias partes)
fica com a tela, que atravessa navegação, sincronização com o banco, sessão,
modal e arrastar. `wk2` (tarefa já mastigada) fica com as regras, que já estão
escritas na spec §5.2, e com os E2E, que estão tabelados na §7.2. `wk3`
(pequeno e isolado) só recebe ajustes pontuais na K4 — nunca uma feature
inteira.

**Portas.** Os emuladores usam portas fixas (Auth 9099, Firestore 8080) e o
Playwright usa a 5500 (reaproveitando um servidor que já esteja nela). Só um
worker roda emulador por vez; o `wk1` não roda emuladores; antes de qualquer
E2E o manager garante que a 5500 está livre ou servindo a worktree certa.

## Onda K0 — Fundação

- **Objetivo**: congelar o que as ondas paralelas compartilham antes de qualquer código.
- **Escopo**: `docs/specs/kanban-comercial.md`, `contracts/openapi.v1.yaml`
  (1.1.0: `Deal`, `DealStage`, `DealSource`, `DealDocument`), este plano e o `NOTES.md`.
- **Depende de / paralela com**: — (sequencial; as outras nascem dela).
- **Critérios de aceite**: spec com requisitos, modelo, regras, testes e §9;
  contrato válido (YAML carrega) e coerente com a §4.1; CI verde no PR.
- **Goal command**: `/goal o PR da K0 tem os checks "Varredura de segredos (gitleaks)" e "Check + dependências + regras do Firestore (emulador)" verdes, stop after 3 tries`

## Onda K1 — Regras `fluxo_deals`

- **Objetivo**: liberar a coleção nova só para membros ativos, no envelope de sempre.
- **Escopo**: `firestore.rules` (bloco da spec §5.2, antes do bloco final que nega
  tudo) e `tests/rules/firestore.rules.test.ts` (novo `describe` com K01–K08,
  reaproveitando os helpers existentes, inclusive o `assertDenied` estrito).
- **Depende de / paralela com**: K0 (regra congelada na §5.2) / paralela com K2
  (arquivos disjuntos).
- **Critérios de aceite**: `npm run test:rules` termina com código 0 e lista
  K01–K08, R01–R13 e X01–X17 como passed; `npm run check` verde; auditoria do
  `firestore-rules-auditor` sem bloqueantes.
- **Goal command**: `/goal npm run test:rules termina com código 0 e a saída lista K01 a K08, R01 a R13 e X01 a X17 como passed, stop after 6 tries`

## Onda K2 — Tela Kanban Comercial

- **Objetivo**: entregar RC-01 a RC-15 e RNC-01 a RNC-06 no `public/index.html`.
- **Escopo**: só `public/index.html`, nos pontos da spec §3.2.
- **Depende de / paralela com**: K0 / paralela com K1 e K3 (arquivos disjuntos;
  seletores e mensagens congelados na §9).
- **Critérios de aceite**: `npm run check` verde; todos os `data-testid` da §9
  presentes; nenhuma tag `<script src>` nova; nenhuma interpolação de dado sem
  `escHtml`; nenhum `onclick` montado com texto de dados; o item fica logo
  abaixo de "Agenda Mensal". O comportamento é provado na K4 pelos E2E.
- **Goal command**: `/goal npm run check termina com código 0 e cada data-testid da tabela da spec kanban-comercial §9 e da §4.4 aparece em public/index.html, stop after 8 tries`

## Onda K3 — E2E do Kanban Comercial (test-first)

- **Objetivo**: transformar a §7.2 em testes Playwright antes de a tela existir.
- **Escopo**: `tests/e2e/comercial.spec.ts` e helpers em `tests/e2e/support/`
  (seletores do Kanban numa lista própria, sem mexer na lista `TEST_IDS` do
  login; leitura de `fluxo_deals` pelo REST do emulador).
- **Depende de / paralela com**: K0 / paralela com K2.
- **Critérios de aceite**: `npm run check` verde (tipos estritos); rodando contra
  a `main` sem a tela, KE01–KE10 falham pelo motivo certo (seletor ausente) e
  E01–E09 passam.
- **Goal command**: `/goal npm run check termina com código 0 e npm run test:e2e lista E01 a E09 como passed e KE01 a KE10 como failed por seletor ausente, stop after 6 tries`

## Onda K4 — Integração

- **Objetivo**: provar a feature inteira e levá-la à `main`.
- **Escopo**: branch de integração com K1+K2+K3; correções pequenas (`wk3`) ou
  maiores (de volta ao `wk1`/`wk2`); prints claro/escuro, computador/celular.
- **Depende de / paralela com**: K1, K2, K3 / —.
- **Critérios de aceite**: `npm run test:e2e` com KE01–KE10 e E01–E09 passed;
  `npm run test:rules` verde; revisão independente sem bloqueantes; PRs com CI
  verde e squash merge.
- **Goal command**: `/goal npm run test:e2e termina com código 0 listando KE01 a KE10 e E01 a E09 como passed, e npm run test:rules termina com código 0, stop after 8 tries`

## Onda K5 — Publicação

- **Objetivo**: colocar o Kanban Comercial no ar sem derrubar ninguém.
- **Escopo**: `npx firebase deploy --only firestore:rules --project prod` e,
  **só depois**, `npx firebase deploy --only hosting --project prod`, a partir da
  `main` com CI verde e **com confirmação explícita do usuário em cada um**.
- **Critérios de aceite**: domínio entrega o mesmo sha256 do `public/index.html`
  da `main`; usuário entra, cria e apaga uma oportunidade de teste.
- **Goal command**: manual (passos de produção ficam fora do goal loop).

## Notas de execução

- Ondas sequenciais rodam na sessão principal, uma branch/PR por onda
  (squash merge, Conventional Commits).
- Uma onda sequencial pode rodar como um **goal loop**: invoque o Goal command
  dela e deixe o avaliador manter a sessão presa aos critérios de aceite em vez
  de confiar em "parece pronto". Feche a onda com a skill `verify` antes de
  marcá-la como ✅.
- Grupos paralelos (A, B, C) rodam em worktrees isoladas — uma frente por agent,
  com os resultados mergeados um PR por vez.
- Quando uma onda terminar, marque-a como ✅ aqui E no `NOTES.md`, e então
  atualize o status atual do `NOTES.md` antes de encerrar a sessão.
