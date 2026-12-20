# Implementation waves — Fluxo

> Specs de origem: [`docs/specs/autenticacao-multiusuario.md`](../specs/autenticacao-multiusuario.md)
> (Fase 1, ondas 0–4b), [`docs/specs/identidade-visual.md`](../specs/identidade-visual.md)
> (V1–V5, C1), [`docs/specs/kanban-comercial.md`](../specs/kanban-comercial.md) (K0–K6),
> [`docs/specs/social-media.md`](../specs/social-media.md) (SM0–SM10),
> [`docs/specs/semana-do-cliente.md`](../specs/semana-do-cliente.md) (CW0–CW9),
> [`docs/specs/tarefas-por-cliente-e-prazos.md`](../specs/tarefas-por-cliente-e-prazos.md) (TK0–TK6),
> [`docs/specs/leads-meta.md`](../specs/leads-meta.md) (LD0–LD14)
> e [`docs/specs/plano-de-acao-integrado.md`](../specs/plano-de-acao-integrado.md) (PA0–PA10).
> Este arquivo é a fonte da verdade do roadmap de ondas; a tabela do
> `NOTES.md` espelha a coluna Status.

## Pré-requisitos sequenciais

Rodam na sessão principal, nesta ordem, antes de qualquer frente paralela.

| Passo | Entrega | Status |
|------|---------|--------|
| S1 | Docs da Fase 1 e config do Claude Code commitados numa branch (as worktrees nascem do último commit) | ✅ |
| S2 | Urgente: cópia local dos dados de produção (só leitura); regras de contenção prontas e testadas, publicadas só com confirmação; backup/PITR decidido pelo dono do projeto — **decidido em 2026-12-10: Blaze com backup diário agendado, na onda LD2** | 🟡 |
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

## Social Media (2026-12-03)

> Spec: [`docs/specs/social-media.md`](../specs/social-media.md). Spec, contrato
> e ondas pelo manager (Claude Code); execução pelos workers Codex conforme o
> perfil definido pelo usuário: `wk1` (tarefa que cruza várias partes), `wk2`
> (tarefa já mastigada), `wk3` (só ajuste pequeno e isolado). Cada onda numa
> worktree própria em `.claude/worktrees/`, criada pelo manager.

### Leva 1 — Produção, Calendário, Aprovação e pedido de material

| Onda | Entrega | Executor | Depende de | Paralela com | Status |
|------|---------|----------|------------|--------------|--------|
| SM0 | Fundação: spec, contrato 1.2.0 (`SocialPost*`, `SocialReview*`), plano, `NOTES.md` | Manager | — | — | ✅ (PR #34) |
| SM1 | Regras `fluxo_sm_posts` e `fluxo_sm_reviews` (`isCeo()`) + testes SM01–SM10 (`firestore.rules`, `tests/rules/`) | `wk2` (+ `wk3`: casos da auditoria) | SM0 | SM2, SM5 | ✅ (PR #35; 46/46; auditoria sem bloqueantes) |
| SM2 | Tela Social Media — Produção: menu, sub-abas, quadro de 7 colunas, ficha do post, prazos por etapa, pedido de material e cobrança, "Enviar para aprovação", tempo real, sessão (`public/index.html`) | `wk1` | SM0 | SM1, SM5 | ✅ |
| SM4 | Aprovação: aba dos CEOs, fila, contador, Aprovar / Pedir ajuste (fila e ficha), CEO aprova direto, coluna Aprovado derivada, "mexeu, aprova de novo", Agendado/Publicado só aprovado (`public/index.html`) | `wk1` | SM2 | SM1, SM5 | ✅ |
| SM3 | Calendário (sub-aba): mês, posts por dia, criar clicando no dia, "Semana sem posts" (`public/index.html`) | `wk2` | SM4 | — | ✅ |
| SM5 | E2E SE01–SE15, escritos antes da tela (`tests/e2e/social.spec.ts`, `tests/e2e/support/`) | `wk2` | SM0 | SM1, SM2, SM4 | ✅ |
| SM6 | Integração: E2E SE01–SE15 + KE01–KE10 + E01–E09 verdes, auditoria das regras, revisão independente, prints, ajustes pequenos, PRs e squash merge | Manager + `wk1` (correções) + `wk3` (ajustes pequenos) | SM1–SM5 | — | ✅ (E2E 34/34, regras 46/46) |
| SM7 | Publicar em produção: **regras primeiro, depois o Hosting** | Usuário confirma | SM6 | — | ✅ (2026-12-03, da `72b651e`; falta o ciclo com um post de teste) |

### Levas 2 e 3 — só depois da Leva 1 em uso (detalhar a spec antes)

| Onda | Entrega | Executor sugerido | Depende de | Status |
|------|---------|-------------------|------------|--------|
| SM8 | Sub-aba "Hoje" (começar, entregar, cobrar), aviso no Dashboard, comentários no post (coleção própria) | `wk1` | SM7 | ⏸ |
| SM9 | Sub-aba "Clientes": perfil da marca, meta de posts por mês, pendências do cliente (`fluxo_sm_brands`) | `wk1` + `wk2` (regras) | SM7 | ⏸ |
| SM10 | Sub-aba "Ideias": captura rápida, etapa `idea` sem data, "virar post" | `wk2` | SM7 | ⏸ |

**Por que este paralelismo é seguro.** SM1 (`firestore.rules`, `tests/rules/`),
SM2/SM4/SM3 (`public/index.html`) e SM5 (`tests/e2e/`) tocam arquivos disjuntos, e
nenhuma muda interface compartilhada: coleções, formato dos documentos,
colunas, seletores e mensagens estão congelados na spec §9 desde a SM0. As três
ondas de tela tocam o **mesmo arquivo** e os mesmos pontos (`showPage`,
`renderCurrentPage`, menu), então são **sequenciais**: SM2 → SM4 → SM3 (a
aprovação vem antes do calendário porque é o fluxo que os E2E SE07–SE12
cobram). Nenhuma onda mexe em `package.json`, `package-lock.json`,
`firebase.json`, `playwright.config.ts`, `vitest.config.ts` nem
`tests/fixtures/`; se precisar, para e pede ao manager.

**A `main` nunca fica com a aba pela metade.** Os PRs de SM2, SM4 e SM3 só são
mergeados juntos na SM6, depois da integração verde (como no Kanban
Comercial), para um deploy de emergência de outra coisa não publicar a aba
incompleta. A SM1 pode entrar antes: regra nova só acrescenta coleções.

**Por que este executor.** `wk1` fica com SM2 e SM4, que atravessam menu,
sincronização com duas coleções, sessão, ficha, arrastar e papel de CEO.
`wk2` fica com SM1 (regra já escrita na spec §5.2), SM5 (casos tabelados na
§7.2) e SM3 (calendário com requisitos e seletores fechados, depois de SM2 e SM4
prontas). `wk3` só recebe ajustes pontuais na SM6 e, como suas aprovações não
são delegadas ao manager, só tarefas que editam arquivo (o manager roda os
testes).

**Portas.** Emuladores em portas fixas (Auth 9099, Firestore 8080) e
Playwright na 5500 (reaproveita servidor que já esteja nela): só um worker roda
emulador por vez, `wk1` não roda emuladores e, antes de qualquer E2E, o manager
garante a 5500 livre ou servindo a worktree certa.

## Onda SM0 — Fundação

- **Objetivo**: congelar o que as ondas paralelas compartilham antes de qualquer código.
- **Escopo**: `docs/specs/social-media.md`, `contracts/openapi.v1.yaml` (1.2.0),
  este plano e o `NOTES.md`.
- **Depende de / paralela com**: — (sequencial).
- **Critérios de aceite**: spec com requisitos RS-01–RS-37, modelo, regras,
  testes e §9; contrato carrega como YAML e bate com a §4; CI verde no PR.
- **Goal command**: `/goal o PR da SM0 tem os checks "Varredura de segredos (gitleaks)" e "Check + dependências + regras do Firestore (emulador)" verdes, stop after 3 tries`

## Onda SM1 — Regras de posts e decisões

- **Objetivo**: liberar posts para membros ativos e decisões só para CEO ativo.
- **Escopo**: `firestore.rules` (função `isCeo()` e os dois blocos da spec
  §5.2, antes do bloco final que nega tudo) e `tests/rules/firestore.rules.test.ts`
  (novo `describe` com SM01–SM09, reaproveitando os helpers e o `assertDenied`
  estrito; a fixture já tem `ceo`, `ceo2`, `staff`, `inactive` e `noprofile`;
  para SM08, desativar o perfil de um CEO com o contexto que ignora regras).
- **Depende de / paralela com**: SM0 / paralela com SM2 e SM5.
- **Critérios de aceite**: `npm run test:rules` termina com código 0 e lista
  SM01–SM09, R01–R13, X01–X17 e K01–K07 como passed; `npm run check` verde;
  auditoria do `firestore-rules-auditor` sem bloqueantes.
- **Goal command**: `/goal npm run test:rules termina com código 0 e a saída lista SM01 a SM09, R01 a R13, X01 a X17 e K01 a K07 como passed, stop after 6 tries`

## Onda SM2 — Tela Social Media: Produção

- **Objetivo**: entregar RS-01, RS-03 a RS-24, RS-35 a RS-37 e RNS-01 a RNS-07
  (sem a aba de aprovação, o calendário, as ações de CEO e as travas de
  Agendado/Publicado da RS-15/RS-31, que são da SM4).
- **Escopo**: só `public/index.html`, nos pontos da spec §3.2. O item de menu e
  a página da aprovação ficaram inteiros para a SM4; a sub-aba Calendário nasce
  com um contêiner vazio (preenchido na SM3). Lê só `fluxo_sm_posts`; a coluna
  Aprovado fica vazia até a SM4.
- **Depende de / paralela com**: SM0 / paralela com SM1 e SM5.
- **Critérios de aceite**: `npm run check` verde; todos os `data-testid` da §4.7
  e da §9 que pertencem a esta onda presentes; nenhum `<script src>` novo;
  nenhum dado sem `escHtml`; nenhum `onclick` montado com dado; prazos da §4.4
  conferidos por checagem em memória (Reels com D = 20 → Roteiro 13, Produção
  15, Pronto 18, Aprovação 19). Comportamento provado na SM6 pelos E2E.
- **Goal command**: `/goal npm run check termina com código 0 e cada data-testid de Produção e da ficha listado na spec social-media §4.7 e §9 aparece em public/index.html, stop after 8 tries`

## Onda SM4 — Aprovação

- **Objetivo**: entregar RS-02, RS-25 a RS-31 e a coluna Aprovado derivada (§4.2, §4.3).
- **Escopo**: `public/index.html`: listener de `fluxo_sm_reviews`, página
  `#page-smapproval` (fila e contador), `#smChangesModal`, botões de CEO na
  ficha, derivação das colunas, aviso de "mexeu, aprova de novo", travas de
  Agendado/Publicado e `applyIdentity`/`showPage` para esconder a aba de quem
  não é CEO.
- **Depende de / paralela com**: SM2 (mesmo arquivo) / paralela com SM1 e SM5.
- **Critérios de aceite**: `npm run check` verde; testids da fila, do pedido de
  ajuste e dos botões de CEO presentes; checagem em memória da derivação de
  colunas (review + decisão approved da mesma revision → Aprovado; revision
  diferente → Em aprovação).
- **Goal command**: `/goal npm run check termina com código 0 e os data-testid nav-sm-approval, sm-approval-badge, sm-queue, sm-queue-item, sm-queue-approve, sm-queue-changes, sm-changes-modal, sm-changes-comment, sm-changes-confirm, sm-changes-error, sm-approve, sm-request-changes e sm-review-status aparecem em public/index.html, stop after 8 tries`

## Onda SM3 — Calendário

- **Objetivo**: entregar RS-32 a RS-34.
- **Escopo**: `public/index.html`: render da sub-aba Calendário em `#smCalendar`
  (grade do mês na convenção da Agenda Mensal, posts por dia com a cor da coluna,
  clique abre a ficha, clique em dia vazio cria com a data, contagem por semana
  e "Semana sem posts").
- **Depende de / paralela com**: SM4 (mesmo arquivo) / —.
- **Critérios de aceite**: `npm run check` verde; testids `sm-calendar`,
  `sm-cal-prev`, `sm-cal-next`, `sm-cal-today`, `sm-cal-day`, `sm-cal-post` e
  `sm-cal-week-empty` presentes.
- **Goal command**: `/goal npm run check termina com código 0 e os data-testid sm-calendar, sm-cal-prev, sm-cal-next, sm-cal-today, sm-cal-day, sm-cal-post e sm-cal-week-empty aparecem em public/index.html, stop after 6 tries`

## Onda SM5 — E2E de Social Media (test-first)

- **Objetivo**: transformar a §7.2 em testes Playwright antes da tela.
- **Escopo**: `tests/e2e/social.spec.ts` e helpers em `tests/e2e/support/`
  (lista própria de testids, leitura de `fluxo_sm_posts` e `fluxo_sm_reviews`
  pelo REST do emulador, permissão de clipboard no contexto do SE06).
- **Depende de / paralela com**: SM0 / paralela com SM1, SM2 e SM4.
- **Critérios de aceite**: `npm run check` verde (tipos estritos); contra a
  `main` sem a tela, SE01–SE15 falham pelo motivo certo (seletor ausente) e
  E01–E09 e KE01–KE10 passam.
- **Goal command**: `/goal npm run check termina com código 0 e npm run test:e2e lista E01 a E09 e KE01 a KE10 como passed e SE01 a SE15 como failed por seletor ausente, stop after 6 tries`

## Onda SM6 — Integração

- **Objetivo**: provar a Leva 1 inteira e levá-la à `main`.
- **Escopo**: branch de integração com SM1+SM2+SM4+SM3+SM5; correções pequenas
  (`wk3`) ou maiores (de volta ao `wk1`/`wk2`); prints claro/escuro em 1920,
  1440, 1366 e 390 px; revisão independente; auditoria das regras.
- **Depende de / paralela com**: SM1–SM5 / —.
- **Critérios de aceite**: `npm run test:e2e` com SE01–SE15, KE01–KE10 e E01–E09
  passed; `npm run test:rules` verde; revisão e auditoria sem bloqueantes; PRs
  com CI verde e squash merge.
- **Goal command**: `/goal npm run test:e2e termina com código 0 listando SE01 a SE15, KE01 a KE10 e E01 a E09 como passed, e npm run test:rules termina com código 0, stop after 8 tries`

## Onda SM7 — Publicação

- **Objetivo**: colocar a Leva 1 no ar sem derrubar ninguém.
- **Escopo**: `npx firebase deploy --only firestore:rules --project prod` e,
  **só depois**, `npx firebase deploy --only hosting --project prod`, da `main`
  com CI verde e **com confirmação explícita do usuário**.
- **Critérios de aceite**: regras no ar com as duas coleções; sem login, 403 em
  posts e decisões; domínio com o mesmo sha256 do `public/index.html` da
  `main`; um CEO e uma pessoa da equipe fazem o ciclo criar → enviar → aprovar
  com um post de teste.
- **Goal command**: manual (passos de produção ficam fora do goal loop).

## Semana do Cliente (2026-12-07)

> Spec: [`docs/specs/semana-do-cliente.md`](../specs/semana-do-cliente.md).
> **Aprovado pelo usuário em 2026-12-07.** Spec, contrato e ondas pelo
> manager (Claude Code); execução pelos workers conforme o perfil definido pelo
> usuário: `wk1` (tarefa que cruza várias partes), `wk2` (tarefa já
> mastigada), `wk3` (só ajuste pequeno e isolado) e **`wk4` (revisor: revisa
> tudo o que os outros entregam, devolve para ajuste até aprovar e só então
> passa o resultado ao manager)**. Cada onda numa worktree própria em
> `.claude/worktrees/`, criada pelo manager.

### Leva 1 — Painel da semana, rotina, números, mês e cópia para a IA

| Onda | Entrega | Executor | Revisão | Depende de | Paralela com | Status |
|------|---------|----------|---------|------------|--------------|--------|
| CW0 | Fundação: spec aprovada, contrato 1.3.0 (`ClientWeek*`), plano, `NOTES.md` | Manager | `wk4` | — | — | ✅ (#39, 2026-12-07) |
| CW1 | Regras `fluxo_cw_profiles` e `fluxo_cw_weeks` + testes CW01–CW07 (`firestore.rules`, `tests/rules/`) | `wk2` | `wk4` + `firestore-rules-auditor` | CW0 | CW2, CW3, CW5 | ✅ (#40, 2026-12-07; não publicada) |
| CW2 | Base da aba: import `query`/`where`/`documentId`/`runTransaction`, menu, página, seletor de semana (§4.5), listeners (fichas no login; semanas por intervalo ao abrir a página, com `cwRangeReady` e "Carregando a semana…"), painel da semana, acompanhar / ficha / parar, sub-aba Ficha, sessão (`public/index.html`) | `wk1` | `wk4` | CW0 | CW1, CW5 | ✅ (aprovada pelo `wk4`; PR da CW6) |
| CW3 | Semana do cliente: rotina por dia com "atrasado", cartões dos objetivos com custo, modal "Números da semana" com validação, `cwSaveWeek` (transação sobre a versão do servidor, troca só o que mudou), controles desabilitados até a resposta do servidor, mensagens de falha (`public/index.html`) | `wk1` | `wk4` | CW2 | CW1, CW5 | ✅ (aprovada pelo `wk4`; PR da CW6) |
| CW4 | Sub-aba Mês (tabela por objetivo com total) e "Copiar para IA" (modelo da §4.6) (`public/index.html`) | `wk2` | `wk4` | CW3 | — | ✅ (aprovada pelo `wk4`; PR da CW6) |
| CW5 | E2E CWE01–CWE16, escritos antes da tela (`tests/e2e/clientweek.spec.ts`, `tests/e2e/support/`) | `wk2` | `wk4` | CW0 | CW1, CW2, CW3 | ✅ (aprovada pelo `wk4`; PR da CW6) |
| CW6 | Integração: E2E CWE01–CWE16 + SE01–SE15 + KE01–KE10 + E01–E09 verdes, regras verdes, auditoria, revisão final, prints, PRs e squash merge | Manager + `wk1` (correções) + `wk3` (ajustes pequenos) | `wk4` (aprovação final) | CW1–CW5 | — | ✅ (#41, 2026-12-07; E2E 50/50, regras 52/52, auditoria OK) |
| CW7 | Publicar em produção: **regras primeiro, depois o Hosting** | Usuário confirma | — | CW6 | — | ✅ (2026-12-07, `main` `1318e32`; 403 sem login; sha256 do domínio = `main`) |

### Leva 1.1 — botão "Excluir" (só CEO), pedido em 2026-12-08

Spec: §2.1.1 (RCW-30 a RCW-34), §3.1.1, §5.2.1, CW08–CW10 e CWE14/CWE17–CWE19.
Workers desta rodada: só `wk1` e `wk2`; **o manager revisa toda entrega**
(não há `wk4`), relendo o diff e rodando os testes ele mesmo, sem confiar no
relatório do worker.

| Onda | Entrega | Executor | Revisão | Depende de | Paralela com | Status |
|------|---------|----------|---------|------------|--------------|--------|
| CW10a | Regras da ficha com `active` de topo (`validCwProfilePayload`, false só CEO) + testes CW08–CW10 (`firestore.rules`, `tests/rules/`) | `wk2` (regra já escrita na §5.2.1: tarefa mastigada) | Manager | spec 1.1 | CW10b, CW10c | ✅ (regras 55/55; teste pega `isMember` no lugar de `isCeo`) |
| CW10b | Tela: `fbWrite(path, value, extra)`, leitura do `active` de topo no listener e no cache, botão "Excluir" no `cw-detail` só para CEO com `confirm` e aviso, tirar `cw-profile-stop`, "(excluído)" no "Acompanhar cliente" (`public/index.html`) | `wk1` (cruza escrita, listener, sessão, modal e permissão) | Manager | spec 1.1 | CW10a, CW10c | ✅ (diff revisado; prints CEO/equipe) |
| CW10c | E2E: CWE14 reescrito + CWE17–CWE19 (`tests/e2e/clientweek.spec.ts`) | `wk2` | Manager | spec 1.1 | CW10a, CW10b | ✅ (E2E 53/53 integrado) |
| CW10d | Integração (E2E inteiro e regras verdes), PR com CI verde, squash merge; publicar **regras antes do Hosting**, só com confirmação do usuário | Manager | — | CW10a–c | — | ✅ (2026-12-08, `main` `715e7d7`, #45; 403 sem login; sha256 do domínio = `main`) |

### Leva 2 — só depois da Leva 1 em uso (detalhar a spec antes)

| Onda | Entrega | Executor sugerido | Depende de | Status |
|------|---------|-------------------|------------|--------|
| CW8 | Objetivos novos pela tela, itens da rotina e texto da instrução da IA editáveis (`fluxo_cw_settings/catalog`) | `wk1` + `wk2` (regras) | CW7 | ⏸ |
| CW9 | Aviso no Dashboard (resumos não enviados, atrasados) e exportar o mês para o cliente | `wk2` | CW7 | ⏸ |

**Como a revisão do `wk4` entra em cada onda.** O manager cria a worktree e
manda a tarefa ao executor → o executor entrega → o manager passa a entrega ao
`wk4` com a spec e os critérios de aceite da onda → o `wk4` revisa e, se não
aprovar, devolve a lista de ajustes ao executor (direto ou pelo manager, se não
alcançar o worker Codex) até aprovar → o `wk4` manda ao manager o resultado
aprovado → o manager roda os gates (`npm run check`, `test:rules`, `test:e2e`)
e só então abre o PR. Nada é mergeado sem a aprovação do `wk4` **e** os gates
verdes.

**Por que este paralelismo é seguro.** CW1 (`firestore.rules`, `tests/rules/`),
CW2/CW3/CW4 (`public/index.html`) e CW5 (`tests/e2e/`) tocam arquivos
disjuntos, e nenhuma muda interface compartilhada: coleções, formato dos
documentos, catálogos, regra de semana, seletores e mensagens estão congelados
na spec §9 desde a CW0. As três ondas de tela tocam o **mesmo arquivo** e os
mesmos pontos (`showPage`, `renderCurrentPage`, menu, listeners), então são
**sequenciais**: CW2 → CW3 → CW4. Nenhuma onda mexe em `package.json`,
`package-lock.json`, `firebase.json`, `playwright.config.ts`,
`vitest.config.ts` nem `tests/fixtures/`; se precisar, para e pede ao manager.

**A `main` nunca fica com a aba pela metade.** Os PRs de CW2, CW3 e CW4 só são
mergeados juntos na CW6, depois da integração verde (como na Social Media).
CW1 e CW5 podem entrar antes: regra nova só acrescenta coleções, e o E2E novo
não roda no CI.

**Por que este executor.** `wk1` fica com CW2 e CW3, que atravessam módulo do
Firebase, menu, listener por intervalo, sessão, modais e a gravação que junta
o que duas pessoas fizeram na mesma semana. `wk2` fica com CW1 (regra já
escrita na spec §5.2), CW5 (casos tabelados na §7.2) e CW4 (tabela e texto
com modelo fechado, depois de CW3 pronta); ordem do `wk2`: CW1 → CW5 → CW4.
`wk3` só recebe ajustes pontuais na CW6 e, como suas aprovações não são
delegadas ao manager, só tarefas que editam arquivo (o manager roda os
testes). `wk4` não implementa: revisa toda onda.

**Portas.** Emuladores em portas fixas (Auth 9099, Firestore 8080) e
Playwright na 5500 (reaproveita servidor que já esteja nela): só um worker roda
emulador por vez, `wk1` não roda emuladores e, antes de qualquer E2E, o manager
garante a 5500 livre ou servindo a worktree certa.

## Onda CW0 — Fundação

- **Objetivo**: congelar o que as ondas paralelas compartilham antes de qualquer código.
- **Escopo**: `docs/specs/semana-do-cliente.md`, `contracts/openapi.v1.yaml`
  (1.3.0), este plano e o `NOTES.md`.
- **Depende de / paralela com**: — (sequencial).
- **Critérios de aceite**: spec aprovada pelo usuário com requisitos
  RCW-01–RCW-29, modelo, regras, testes e §9; contrato carrega como YAML e
  bate com a §4; CI verde no PR.
- **Goal command**: `/goal o PR da CW0 tem os checks "Varredura de segredos (gitleaks)" e "Check + dependências + regras do Firestore (emulador)" verdes, stop after 3 tries`

## Onda CW1 — Regras de fichas e semanas

- **Objetivo**: liberar as duas coleções para membros ativos, com id validado e sem exclusão.
- **Escopo**: `firestore.rules` (os dois blocos da spec §5.2, antes do bloco
  final que nega tudo; comentário do topo citando a spec) e
  `tests/rules/firestore.rules.test.ts` (novo `describe` com CW01–CW06,
  reaproveitando os helpers e o `assertDenied` estrito; a fixture já tem `ceo`,
  `staff`, `inactive` e `noprofile`; CW05 semeia os documentos com o contexto
  que ignora regras).
- **Depende de / paralela com**: CW0 / paralela com CW2, CW3 e CW5.
- **Critérios de aceite**: `npm run test:rules` termina com código 0 e lista
  CW01–CW06, R01–R13, X01–X17, K01–K07 e SM01–SM09 como passed; `npm run
  check` verde; auditoria do `firestore-rules-auditor` sem bloqueantes;
  aprovação do `wk4`.
- **Goal command**: `/goal npm run test:rules termina com código 0 e a saída lista CW01 a CW06, R01 a R13, X01 a X17, K01 a K07 e SM01 a SM09 como passed, stop after 6 tries`

## Onda CW2 — Base da aba

- **Objetivo**: entregar RCW-01 a RCW-10, RCW-18 a RCW-22, RCW-28, RCW-29,
  RNCW-01 a RNCW-07, a parte de carregamento da RCW-12a (`cwRangeReady`,
  `cw-week-loading`) e a RCW-17 só para o "Acompanhamento detalhado" da ficha
  em modo leitura (sem rotina, números, mês e cópia, que são da CW3 e CW4).
- **Escopo**: só `public/index.html`, nos pontos da spec §3.2. Funções de data
  da §4.5 (`cwWeekStart`, `cwWeekMonth`, `cwWeeksOfMonth`, rótulo) com datas
  locais (regra de datas da RNCW-03); `cwMoney` (§4.3); listener de semanas
  criado na primeira abertura da página, com `includeMetadataChanges: true` e
  `cwRangeReady` só depois de snapshot com `fromCache === false` (e o texto
  sem internet no `cw-week-loading`); leitor `isClientWeekData` exigindo
  `id === snap.id`; catálogos `CW_GOALS` e `CW_CHECKLIST` completos; leitores tolerantes
  que preservam itens desconhecidos. O painel já mostra rotina, atrasados,
  números e resumo a partir das semanas lidas (a contagem é a mesma que a CW3
  usa). As sub-abas Semana e Mês nascem com contêineres vazios (preenchidos na
  CW3 e na CW4).
- **Depende de / paralela com**: CW0 / paralela com CW1 e CW5.
- **Critérios de aceite**: `npm run check` verde; os `data-testid` da §9 que
  pertencem a esta onda e os da ficha (§4.7) presentes; nenhum `<script src>`
  novo e o Firebase só em 10.12.0; nenhum dado sem `escHtml`; nenhum `onclick`
  montado com dado; a tabela de exemplos da §4.5 conferida por checagem em
  memória; aprovação do `wk4`. Comportamento provado na CW6 pelos E2E.
- **Goal command**: `/goal npm run check termina com código 0 e cada data-testid do painel, do seletor de semana e da ficha listado na spec semana-do-cliente §4.7 e §9 aparece em public/index.html, stop after 8 tries`

## Onda CW3 — Rotina e números da semana

- **Objetivo**: entregar RCW-11 a RCW-17 (a RCW-17 aqui é o "Melhor criativo"),
  incluindo RCW-12a (desabilitar rotina e números enquanto `cwRangeReady` é
  `false`) e RCW-12b (mensagens de falha).
- **Escopo**: `public/index.html`: sub-aba Semana (rotina por dia e grupo, com
  "atrasado"; cartões dos objetivos com custo da §4.3), `#cwNumbersModal` com
  validação (inclusive `validity.badInput`), aviso de descarte e
  `cwSaveWeek(weekId, mutate)` com `runTransaction`, `mutate` pura e
  `syncTrack(p, { silentError: true })` (§3.3): marcar item grava o
  estado da caixa; salvar números troca só os objetivos alterados; sem internet
  não grava e avisa.
- **Depende de / paralela com**: CW2 (mesmo arquivo) / paralela com CW1 e CW5.
- **Critérios de aceite**: `npm run check` verde; testids `cw-check`,
  `cw-goal-card`, `cw-cost`, `cw-edit-numbers`, `cw-week-loading`, os do modal de números (§4.7)
  presentes; checagem em memória: (a) `mutate` de marcar é idempotente (marcar
  um item já marcado no servidor continua marcado); (b) `mutate` de números
  sobre uma versão do servidor com item marcado e outro objetivo preenchido
  mantém os dois; (c) semana vinda do cache, com o listener do intervalo ainda
  sem resposta do servidor → rotina e "Preencher números" desabilitados, e
  um snapshot só de metadados com `fromCache === false` os habilita; (e) com a
  transação falhando, a barra de sincronização não mostra "fica só neste
  navegador";
  (d) custo: 40 e 100 → R$ 2,50; alcance 10 000 e 50 → R$ 5,00 por mil;
  resultado 0 → "—";
  aprovação do `wk4`.
- **Goal command**: `/goal npm run check termina com código 0 e os data-testid cw-check, cw-goal-card, cw-cost, cw-edit-numbers, cw-numbers-modal, cw-numbers-goal, cw-numbers-save, cw-numbers-error e os nove cw-f-* da spec semana-do-cliente §4.7 aparecem em public/index.html, stop after 8 tries`

## Onda CW4 — Mês e cópia para a IA

- **Objetivo**: entregar RCW-23 a RCW-27.
- **Escopo**: `public/index.html`: sub-aba Mês em `cw-month` (tabela por
  objetivo, linha por semana do mês, total, clique leva à semana) e botão
  "Copiar para IA" com o texto exato da §4.6 (`CW_AI_PROMPT`, blocos por
  objetivo, comparação com a semana anterior, ações marcadas).
- **Depende de / paralela com**: CW3 (mesmo arquivo) / —.
- **Critérios de aceite**: `npm run check` verde; testids `cw-month`,
  `cw-month-table`, `cw-month-row`, `cw-month-total` e `cw-copy-ai` presentes;
  checagem em memória do texto gerado para uma semana de exemplo (linhas vazias
  omitidas, "(semana anterior: …)" só quando existe); aprovação do `wk4`.
- **Goal command**: `/goal npm run check termina com código 0 e os data-testid cw-month, cw-month-table, cw-month-row, cw-month-total e cw-copy-ai aparecem em public/index.html, stop after 6 tries`

## Onda CW5 — E2E da Semana do Cliente (test-first)

- **Objetivo**: transformar a §7.2 em testes Playwright antes da tela.
- **Escopo**: `tests/e2e/clientweek.spec.ts` e helpers em `tests/e2e/support/`
  (lista própria de testids, semear cliente do Health Score e ler
  `fluxo_cw_profiles` e `fluxo_cw_weeks` pelo REST do emulador, `page.clock`
  para as datas, permissão de clipboard no contexto do CWE11).
- **Depende de / paralela com**: CW0 / paralela com CW1, CW2 e CW3.
- **Critérios de aceite**: `npm run check` verde (tipos estritos); contra a
  `main` sem a tela, CWE01–CWE16 falham pelo motivo certo (seletor ausente) e
  E01–E09, KE01–KE10 e SE01–SE15 passam; aprovação do `wk4`.
- **Goal command**: `/goal npm run check termina com código 0 e npm run test:e2e lista E01 a E09, KE01 a KE10 e SE01 a SE15 como passed e CWE01 a CWE16 como failed por seletor ausente, stop after 6 tries`

## Onda CW6 — Integração

- **Objetivo**: provar a Leva 1 inteira e levá-la à `main`.
- **Escopo**: branch de integração com CW1+CW2+CW3+CW4+CW5; correções pequenas
  (`wk3`) ou maiores (de volta ao `wk1`/`wk2`); prints claro/escuro em 1920,
  1440, 1366 e 390 px; revisão final do `wk4`; auditoria das regras.
- **Depende de / paralela com**: CW1–CW5 / —.
- **Critérios de aceite**: `npm run test:e2e` com CWE01–CWE16, SE01–SE15,
  KE01–KE10 e E01–E09 passed; `npm run test:rules` verde; aprovação final do
  `wk4` e auditoria sem bloqueantes; PRs com CI verde e squash merge.
- **Goal command**: `/goal npm run test:e2e termina com código 0 listando CWE01 a CWE16, SE01 a SE15, KE01 a KE10 e E01 a E09 como passed, e npm run test:rules termina com código 0, stop after 8 tries`

## Onda CW7 — Publicação

- **Objetivo**: colocar a Leva 1 no ar sem derrubar ninguém.
- **Escopo**: `npx firebase deploy --only firestore:rules --project prod` e,
  **só depois**, `npx firebase deploy --only hosting --project prod`, da `main`
  com CI verde e **com confirmação explícita do usuário**.
- **Critérios de aceite**: regras no ar com as duas coleções; sem login, 403 em
  fichas e semanas; domínio com o mesmo sha256 do `public/index.html` da
  `main`; uma pessoa acompanha um cliente de teste, marca um item, preenche
  números e copia o texto para a IA.
- **Goal command**: manual (passos de produção ficam fora do goal loop).

## Tarefas por cliente e prazos do plano de ação (2026-12-10)

> Spec: [`docs/specs/tarefas-por-cliente-e-prazos.md`](../specs/tarefas-por-cliente-e-prazos.md).
> Pedido do usuário em 2026-12-10, com as decisões da §8 da spec. Spec,
> contrato e ondas pelo manager (Claude Code); execução pelos workers no
> perfil definido pelo usuário: `wk1` (tarefa que cruza várias partes), `wk2`
> (tarefa já mastigada) e `wk3` (só ajuste pequeno e isolado, nunca feature
> inteira). **O manager revisa toda entrega**, relendo o diff e rodando os
> testes ele mesmo. Cada onda numa worktree própria em `.claude/worktrees/`,
> criada pelo manager a partir da `main` com a TK0. Sem mudança de regras do
> Firestore: a publicação é só do Hosting.

| Onda | Entrega | Executor (por quê) | Revisão | Depende de | Paralela com | Status |
|------|---------|--------------------|---------|------------|--------------|--------|
| TK0 | Spec, contrato 1.5.0 (`Task.fromPlanText`), este plano e `NOTES.md` | Manager | — | — | — | ✅ (#47) |
| TK1 | Aba Tarefas em blocos por cliente + filtro "Cliente" (§2.1, §3.2): `#tkClient`, `tasksFilter.client`, `tkCollapsed`, `toggleTaskGroup`, `renderTasks`, CSS (`public/index.html`) | `wk2` (marcação e regras já escritas na spec: tarefa mastigada; mexe só na aba Tarefas) | Manager | TK0 | TK2, TK3a | ✅ (`a73e28d`, diff revisado) |
| TK2 | Prazos do plano (§2.2, §4.1): `hsPlanDueDate`, regex do prazo, "adicionada" calculado, `fromPlanText`, os três caminhos de adicionar (aba Reuniões, bolinha, modal) com responsável, prompt (`public/index.html`) | `wk1` (cruza a aba Reuniões, o modal de reunião, a lista global de tarefas e o contrato) | Manager | TK0 | TK1, TK3a | ✅ (`5ce49ed`, diff revisado; TKE05 22/22) |
| TK3a | Helper do E2E `tests/e2e/support/tasks.ts`: semear `fluxo/tasks`, semear cliente com reunião e plano, ler `fluxo/tasks` (reusa `seedStoredDoc`/`readStoredDoc`) | `wk3` (arquivo pequeno e isolado; só edita, o manager roda) | Manager | TK0 | TK1, TK2 | ✅ (`a822157`) |
| TK3b | E2E TKE01–TKE10 (`tests/e2e/tasks.spec.ts`), contra os seletores congelados da §9 | `wk2` (casos tabelados na §7: mastigado) | Manager | TK1, TK3a | TK2 | ✅ (`21792df`; achou o RTK-08) |
| TK4 | Integração: juntar TK1, TK2 e TK3 numa branch, `check` + regras + E2E inteiro verdes, prints, PR com CI verde, squash merge | Manager (+ `wk3` para ajuste pequeno de teste, se precisar) | — | TK1–TK3b | — | ✅ (#48, `main` `3299921`; RTK-08 do `wk3`; E2E 63/63, regras 55/55, prints) |
| TK5 | Publicar **só o Hosting** a partir da `main` com CI verde | Usuário confirma | — | TK4 | — | ✅ (2026-12-10, `main` `3299921`; sha256 do domínio = `main`) |
| TK6 | Apagar as 27 tarefas da reunião da Tuva Plast em `fluxo/tasks` (§2.3): cópia em `backups/`, filtro pelos dois ids, contagem 27/1, gravação pelo MCP, leitura logo depois e 2 min depois | Manager; usuário confirma no `firebase-mcp-guard` | — | TK5 (para as ações voltarem como pendentes e serem readicionadas com o prazo certo) | — | ✅ (2026-12-10 20:12 UTC, com confirmação; cópia em `backups/`; gravação condicionada ao `updateTime` lido; 27 apagadas, 1 mantida; cliente intocado) |

## Leads do Meta Ads com aviso no WhatsApp (2026-12-10)

> Spec: [`docs/specs/leads-meta.md`](../specs/leads-meta.md). ADR:
> [`0003`](../adr/0003-cloud-functions-blaze-webhook.md). Pedido do usuário em
> 2026-12-10, validado em duas rodadas com o AISAC e com as decisões D1–D5 da
> §8 da spec. Spec, ADR, contrato e ondas pelo manager. Execução pelos workers:
> `wk1` (cruza várias partes), `wk2` (tarefa já mastigada) e `wk3` (ajuste
> pequeno e isolado). **O manager revisa toda entrega**, relendo o diff e
> rodando os testes ele mesmo. Cada onda numa worktree própria em
> `.claude/worktrees/`, a partir da `main` com a LD0. **Primeiro backend do
> projeto e primeira mudança de plano de cobrança**: tudo que toca produção
> (Blaze, backup, secrets, deploy de regras, Hosting e função) é feito com o
> usuário, com confirmação explícita, nunca por worker.

| Onda | Entrega | Executor (por quê) | Revisão | Depende de | Paralela com | Esforço | Status |
|------|---------|--------------------|---------|------------|--------------|---------|--------|
| LD0 | Spec, ADR-0003, contrato 1.6.0 (`POST /brformsWebhook`, `Lead`, `LeadTracking`, `LeadMeta`), este plano e `NOTES.md` | Manager | — | — | — | 3 h | ✅ (#50, `main` `7d5d18c`) |
| LD1 | **Preparação fora do código (usuário, com roteiro do manager)**: (a) conta Meta Business e WABA, **chip novo** verificado por SMS, nome "Alertas VRA", system user só com `whatsapp_business_messaging`; (b) template `novo_lead_qualificado` da §5.4 pedido como **utility, uma vez**; (c) aceite por escrito dos 4 CEOs (só a data vai ao NOTES); (d) contas e perfis dos **2 CEOs novos, Xavier e Rose** (papel `ceo`, `routine_Xavier`/`routine_Rose`), pelo `docs/how-to/adicionar-pessoa.md`; rodízio `Bruno, Julia, Xavier, Rose` (Q2 ✅); depois de criadas, `AGENTS.md` passa a dizer 6 pessoas (4 CEOs, 2 na equipe); (e) aviso de privacidade no formulário (RLD-74); (f) capturar o payload real com dados fictícios num webhook.site → `tests/fixtures/brforms/sample.json`; (g) parâmetros de URL no anúncio e, com ele no ar, um clique real com envio de teste: `site_source_name`/`placement` vazios → tirar e ficar só com os ids (Q3 ✅); Q1 ✅ (`STORE_FBCLID=true`) | Usuário (contas, chip, aceites e cliques são dele) + manager | Manager confere a fixture (sem dado real) | LD0 | LD2–LD6 | 1–2 h do usuário + **1 a 3 dias de calendário** (revisão do template, até 24 h) | 🟡 ver NOTES.md (2026-12-11) |
| LD2 | **Blaze e guarda-corpos (produção)**: upgrade; orçamento com alertas R$ 20 e R$ 50; teto de gasto nas Cloud Functions; **backup diário agendado** (retenção 14 dias) + **restauração de teste** num banco temporário apagado depois; conta de serviço `leads-ingest` só com `roles/datastore.user`. Fecha o **S2** | Manager com o usuário (cartão e confirmações são dele; nada por worker) | — | LD0 | LD1, LD3–LD6 | 2–3 h | 🟡 VPS no lugar do Blaze (ADR-0004); backup e ensaio ok |
| LD3 | **Endurecer o front contra XSS** (RLD-80–82): `escHtml` em `subTxt` e `when`; ids seguros na leitura das listas (`isObjectList`/`parseStored`), conferido contra a cópia mais recente de `backups/` (0 descartados); E2E XE01–XE02 (`tests/e2e/xss.spec.ts`) | Manager, na sessão, a pedido do usuário (2026-12-10) | Agente `code-reviewer` (2 bloqueantes e 6 achados, todos tratados) | LD0 | LD1, LD2, LD4, LD5 | 3 h | ✅ (branch `fix/ld3-xss-hardening`; regras 55/55, E2E 68/68; 306 itens dos backups, 0 descartados; falta o PR) |
| LD4 | **Regras** de `fluxo_leads` da §5.3 (+ deny de `fluxo_lead_tracking` e `fluxo_lead_meta` pelo catch-all) e testes LR01–LR15 em `tests/rules/` | `wk2` (regra escrita na spec, casos tabelados: mastigado) | Manager + agente `firestore-rules-auditor` | LD0 | LD1–LD3, LD5 | 2 h | ⏳ |
| LD5 | **Cloud Function** `functions/` (§3.2): `brformsWebhook` com token, schema, mapeamento, normalização, transação idempotente com rodízio e contadores, aviso com limpeza de parâmetros e teto, log sem dado pessoal; testes LF01–LF32 (vitest + emulador do Firestore, WhatsApp simulado); `firebase.json` (functions, emulador 5001, `firestore.indexes.json` com TTL — conferir o suporte do CLI), scripts `npm` e passo no CI; fixture de exemplo fictícia até a LD1 trazer a real | `wk1` (backend novo que cruza contrato, config do Firebase, CI e testes) | Manager + agentes `code-reviewer` e `threat-modeler` | LD0 | LD1–LD4, LD6 | 6–8 h | ⏳ |
| LD6 | **Aba Leads** (RLD-40–47, seletores da §11): item só para CEO, listener `limit(100)`, Meus/Todos, status, responsável, nota (`leadUpdate`), selo de aviso, possível repetido, `?lead=<id>`; E2E LE01–LE08 (`tests/e2e/leads.spec.ts`, leads semeados com as regras desligadas, como o Admin SDK) | `wk2` (tela e seletores congelados na spec) | Manager | LD4 (regras para o E2E) | LD5 | 4–5 h | ⏳ |
| LD7 | **Integração**: juntar LD3–LD6; `check`, regras, testes da função e E2E inteiro verdes; revisão independente (`code-reviewer`), auditoria das regras e threat model do diff; `AGENTS.md`/`CLAUDE.md` (stack, como rodar, deploy da função); PR com CI verde e squash merge | Manager (+ `wk3` para ajuste pequeno de teste) | — | LD3–LD6 | — | 2 h | ✅ (#53) |
| LD8 | **Publicação (com confirmação do usuário em cada passo)**: (1) regras; (2) Hosting; (3) o usuário grava os secrets (`firebase functions:secrets:set`, valores nunca no chat); (4) deploy da função + `functions:artifacts:setpolicy`; (5) políticas de TTL; (6) roteiro da §7.4 com o payload fictício (`curl --data-binary`), reenvio e um lead real do time; (7) URL no BRForms | Usuário confirma; manager executa | — | LD1, LD2, LD7 | — | 2 h | ✅ no VPS (2026-12-17); limpeza própria no lugar do TTL (#60) |
| LD9 | **Uma semana de observação**: avisos chegando, selos, custo no faturamento, logs sem dado pessoal; ajustes; `NOTES.md` | Manager + usuário | — | LD8 | — | 1 h + acompanhamento | ⏳ |

**MVP (LD0–LD9): ~23–28 h de trabalho**, mais 1 a 3 dias de calendário na
Meta. O caminho crítico é LD1 (template aprovado) e LD2 (Blaze e backup) →
LD8. LD3–LD6 rodam em paralelo enquanto isso.

**Fase 2 (detalhar a spec antes, depois de 1 semana em uso; spec §10)**:

| Onda | Entrega | Status |
|------|---------|--------|
| LD10 | Reenvio de aviso (cron), webhook de status da Meta (`X-Hub-Signature-256`), resumo diário só com pendência | ⏸ |
| LD11 | `fluxo_lead_keys` com HMAC-SHA256 + `keyVersion`, mesma retenção do lead | ⏸ |
| LD12 | "Virar oportunidade" → `fluxo_deals` com `source: meta_ads` | ✅ (#56) |
| LD13 | Paginação e filtro de status no servidor (índice composto) | ⏸ |
| LD14 | CAPI `QualifiedLead` (só se Q1 = sim) | ⏸ |

## Comercial integrado

Spec: [comercial-integrado.md](../specs/comercial-integrado.md). Sem mudança de
regras; contrato 1.9.0.

| Parte | Entrega | Status |
|-------|---------|--------|
| A | Cartão ganho → cliente no Health Score; próximo passo → tarefa da Julia | ✅ (#64, no ar) |
| B | Funil do mês na CEO View | ✅ (#64, no ar) |
| C | Cartão ganho → tarefa de onboarding (RCI-15) | ✅ (#65, no ar) |

## Plano de ação integrado (2026-12-20)

> Spec: [`docs/specs/plano-de-acao-integrado.md`](../specs/plano-de-acao-integrado.md).
> Spec e plano aprovados pelo usuário em 2026-12-20.
> Execução pelos workers no perfil definido pelo usuário: `wk1` (cruza várias
> partes), `wk2` (tarefa mastigada), `wk3` (só ajuste pequeno e isolado). **O
> manager revisa toda entrega**, relendo o diff e rodando os testes ele mesmo.
> Cada onda numa worktree própria, criada pelo manager. Sem mudança de regras:
> a publicação é só do Hosting, com confirmação do usuário.

### Entrega 1 — do registro à tarefa certa

| Onda | Entrega | Executor (por quê) | Revisão | Depende de | Paralela com | Status |
|------|---------|--------------------|---------|------------|--------------|--------|
| PA0 | Spec, contrato 1.10.0 (`Task.waitingClient`), este plano | Manager | Usuário | — | — | ✅ (aprovada em 2026-12-20) |
| PA1 | Prompt novo, três links de IA, aviso de data e leitura da resposta (§2.1, §4.1, §4.2): `hsBuildPlanPrompt`, `hsTranscriptDate`, `hsPlanLines`, `hsParseAction`; testes PAE01–PAE04 | `wk2` (texto, funções puras e casos já escritos na spec) | Manager | PA0 | PA2 | ✅ (`79352a8`) |
| PA2 | Helpers de teste: `waitingClient` e datas em `tests/e2e/support/tasks.ts`; seletores da §9 | `wk3` (um arquivo pequeno e isolado; só edita) | Manager | PA0 | PA1 | ✅ (`02b1afa`) |
| PA3 | Tela de conferência e criação das tarefas, selo "Aguardando cliente" e caixa no modal de tarefa (§2.2, §2.3); testes PAE05–PAE10; TKE06–TKE10 pela conferência | `wk1` (cruza reunião, cliente, lista de tarefas, Dashboard e modal de tarefa) | Manager + agente `code-reviewer` | PA1, PA2 | — | ✅ (`94dfdd0`) |
| PA4 | Integração: `check`, regras e E2E inteiro verdes, prints (claro, escuro, celular), PR com CI verde, squash merge | Manager (+ `wk3` para ajuste pequeno de teste) | — | PA3 | — | 🟡 tudo verde localmente (E2E 125, regras 74, hosting 6, hooks 46); falta o PR |
| PA5 | Publicar o Hosting e testar com uma reunião real | Usuário confirma e testa | — | PA4 | — | ⏳ |

### Entrega 2 — o plano aparece no resto do Fluxo

| Onda | Entrega | Executor (por quê) | Revisão | Depende de | Paralela com | Status |
|------|---------|--------------------|---------|------------|--------------|--------|
| PA6 | Andamento na reunião, "Ficou da última vez", pendências no prompt, linha na carteira e bloco na CEO View (§2.4); testes PAE20–PAE23 | `wk1` (cruza Health Score, tarefas, prompt e CEO View) | Manager | PA5 | PA7 | ⏳ |
| PA7 | Reunião do cliente na Agenda Mensal e no calendário do Dashboard (§2.5); teste PAE24 | `wk2` (quatro funções apontadas na spec, só leitura) | Manager | PA5 | PA6 | ⏳ |
| PA8 | Integração: suíte inteira, prints, PR com CI verde, squash merge | Manager (+ `wk3`) | `code-reviewer` | PA6, PA7 | — | ⏳ |
| PA9 | Publicar o Hosting | Usuário confirma | — | PA8 | — | ⏳ |
| PA10 | Uma semana de uso: ajustar o prompt com o que a equipe perceber; `NOTES.md` | Manager + usuário | — | PA9 | — | ⏳ |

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
