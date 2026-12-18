# NOTES — Fluxo

Memória de trabalho do projeto: status atual, roadmap e diário de sessões.
Leia antes de começar; atualize antes de encerrar.

## Current status

- **Fase atual**: Fase 1 — autenticação multiusuário (login e senha por pessoa).
- **Situação**: S1, S3, S4 e S5 concluídos; S2 com pendência (backup).
  **App servido pelo Firebase Hosting em `https://crm.somosvra.com.br` desde
  2026-11-16.** **Login em produção desde 2026-11-18 (cutover, Onda 4b):**
  app novo e regras completas no ar; sem login, leitura e escrita recebem 403
  (conferido). Bruno entrou e testou (CEO View, tarefas, clientes, criar
  tarefa). Pendente: primeiro acesso de Júlia, Vinicius e Luiza — contas e
  perfis criados; a senha sai do "Esqueci minha senha".
- **Restrição do usuário (2026-11-16): nenhum plano pago por enquanto** —
  Firebase Spark, GitHub Free. **Substituída em 2026-12-10 para o Firebase
  (ADR-0003):** o usuário escolheu o plano Blaze, com orçamento, alertas, teto
  nas Functions e backup diário agendado (onda LD2); o GitHub segue Free.
  Consequências até a LD2:
  - backup: sem PITR/backup gerenciado → exportação diária criptografada via
    GitHub Actions (spec a escrever); até lá, cópia local em `backups/`
    (recomendado ao usuário criptografar com `gpg -c`);
  - proteção da `main`: ruleset do GitHub "Proteger main" (desde 2026-11-17,
    gratuito com o repositório público) — PR obrigatório, os dois checks do CI
    verdes e branch atualizada, só squash, sem force push nem exclusão, sem
    bypass; mais `.githooks/pre-push` e regras `deny` locais.
- **S5**: concluído. PR #7 (`6088d65`); Hosting no `web.app` e, depois da
  troca de DNS, em `crm.somosvra.com.br` (ALIAS da CDN da Hostinger trocado
  por `CNAME crm → fluxo-app-59174.web.app`; certificado Google Trust Services
  emitido em ~16 min, renovação automática). Conferido: conteúdo idêntico,
  cabeçalhos, 404s; testado pelo usuário no navegador. **Pendente (RH-08):
  até 2026-11-23, apagar só os arquivos/site `crm` na Hostinger**, sem apagar
  os registros DNS `crm` e sem desligar a CDN do site (pode reescrever o
  DNS); conferir o CNAME depois. Plano de volta até lá: spec de hospedagem §4.
- **Frentes (desde 2026-11-17)**: A (front, Ondas 1 → 3) no **Codex**, pelo
  usuário, até a Onda 1; a partir daí o Claude Code assume como manager (pedido
  do usuário, com autonomia para commit/PR/merge, sem produção). B e C com
  subagentes coordenados pelo Claude Code.
  - **Onda 1** (Codex, commit `8ed8183`): login, gate de sessão, "Sair",
    "Esqueci minha senha", autosave só com sessão. Testada pelo usuário.
  - **Onda 2** (PR #12): regras completas + R01–R13 e X01–X17, auditadas;
    publicadas no cutover (2026-11-18), depois do app novo.
  - **Onda 4a** (PR #11): E2E E01–E08 e how-to do cutover.
  - **Onda 3** (PR #16, que substituiu o #14): `PEOPLE` de `fluxo_users`, rotina
    pelo `routineId`, `fbWrite` com `updatedBy`/`updatedAt`, autosave só com
    alteração. E2E **E01–E08 verdes** contra as regras completas.
- **CI (2026-11-17)**: parou por cobrança da conta com o repositório privado;
  o usuário tornou o repositório **público** (Actions gratuito). Histórico
  conferido antes dos merges: nunca entrou `backups/`, arquivo de ambiente
  real nem chave. Onda 1 mergeada (#13); gate de SCA com exceção datada (#15);
  Onda 3 mergeada (#16). E2E **8/8 na `main` final** (`9e8cb14`); com o
  E09 (avatar do celular pede confirmação), 9/9.
- **Identidade visual VRA (2026-11-18)**: paleta creme `#FAFAF4`, laranja
  `#D9540D` e verde escuro `#1A4A09` (o usuário trocou o `#29710E` depois dos prints), e logo nova (monograma) na branch
  `feat/brand-colors-logo` ([spec](docs/specs/identidade-visual.md)). Ondas
  V1–V5 ✅: E2E 9/9, 38 prints, revisão com contraste corrigido; PR #20
  mergeado (`07cccfb`) e **Hosting publicado em 2026-11-18** com confirmação
  do usuário (domínio entrega o mesmo sha256 da `main`). Execução pelos workers
  Codex `junin-1` e `junin02`; spec e ondas pelo manager.
- **Kanban Comercial (desde 2026-12-03)**: aba nova de funil de vendas, logo
  abaixo de "Agenda Mensal" ([spec](docs/specs/kanban-comercial.md)); uma
  oportunidade por documento em `fluxo_deals/{dealId}`. Ondas K0–K6 no plano;
  execução pelos workers Codex `wk1`, `wk2` e `wk3`; spec, contrato e ondas
  pelo manager, com delegação total do usuário por 8 h. K0–K4 ✅ em
  2026-12-03: spec (#27), regras (#29), E2E (#30) e tela mergeados; E2E
  **19/19** (KE01–KE10 + E01–E09), regras 37/37, revisão independente e
  auditoria das regras sem bloqueantes. **No ar desde 2026-12-03 (K5)**, da
  `main` `64f3d40`, com confirmação do usuário: regras primeiro, depois o
  Hosting; quadro sem rolagem horizontal no computador (#32). Falta o
  usuário entrar em produção e criar/apagar uma oportunidade de teste.
  A "segunda aba" (Q-K1) é a de Social Media (abaixo).
- **Social Media (desde 2026-12-03)**: aba "Social Media" (Produção,
  Calendário; depois Hoje, Clientes, Ideias) e aba "Aprovação - Social Media"
  só para CEOs ([spec](docs/specs/social-media.md)). Um post por documento em
  `fluxo_sm_posts/{postId}`; decisão do CEO em `fluxo_sm_reviews/{postId}`,
  que **só CEO grava** (regra `isCeo()`). Dor principal: prazo estourando na
  produção (começo tardio e espera do cliente) → prazos por etapa calculados da
  data de publicação e pedido de material com cobrança pronta. Ondas SM0–SM10
  no plano; Leva 1 = SM0–SM7. Spec e ondas pelo manager; execução pelos
  workers `wk1`/`wk2`/`wk3` conforme o perfil de cada um. **SM0–SM6 ✅ em
  2026-12-03**: regras na `main` (#35), E2E **34/34** (SE01–SE15, KE01–KE10,
  E01–E09), regras 46/46, auditoria e revisão independente sem bloqueantes,
  prints conferidos. **No ar desde 2026-12-03 (SM7)**, da `main` `72b651e`,
  com confirmação do usuário: regras primeiro, depois o Hosting; sem login,
  403 nas duas coleções; domínio igual à `main`. Falta um CEO e uma pessoa da
  equipe fazerem o ciclo criar → enviar → aprovar com um post de teste, e
  validar a tabela de prazos (spec §4.4) com Luiza e Júlia. Levas 2 e 3
  (SM8–SM10) só depois da Leva 1 em uso.
- **Semana do Cliente (desde 2026-12-07)**: aba nova que substitui a planilha
  "Acompanhamento geral clientes tráfego" ([spec](docs/specs/semana-do-cliente.md)).
  Painel da semana com todos os clientes acompanhados (rotina feita,
  atrasados, números preenchidos, resumo enviado); por cliente, rotina de
  segunda a sexta como checklist, números por objetivo (Seguidores, Mensagens,
  Ser mais conhecido) com custo calculado, visão do mês e "Copiar para IA".
  Ficha em `fluxo_cw_profiles/{clientId}` e semana em
  `fluxo_cw_weeks/<segunda>_<clientId>`; todo membro lê e grava, ninguém
  apaga. **Spec e ondas aprovadas pelo usuário em 2026-12-07** (com os
  padrões da §8). Ondas CW0–CW9; Leva 1 = CW0–CW7. Execução pelos workers
  `wk1`/`wk2`/`wk3`, com **`wk4` revisando toda entrega** antes do merge.
  **No ar desde 2026-12-07 (CW7)**, da `main` `1318e32` (#39, #40, #41):
  regras primeiro, depois o Hosting, com confirmação do usuário. Falta só o
  uso real pela equipe (acompanhar um cliente, marcar, preencher, copiar).
  Leva 2 (CW8–CW9) só depois da Leva 1 em uso.
  **Leva 1.1 (2026-12-08)**: botão "Excluir" na página do cliente, só CEO,
  que tira o cliente da lista e guarda o histórico (substitui o "Parar de
  acompanhar"). `active` de topo na ficha, garantido pela regra (contrato
  1.4.0). **No ar desde 2026-12-08** (CW10d), da `main` `715e7d7` (#45),
  com confirmação do usuário: regras primeiro, depois o Hosting.
- **Tarefas por cliente e prazos do plano (desde 2026-12-10)**: spec
  [`docs/specs/tarefas-por-cliente-e-prazos.md`](docs/specs/tarefas-por-cliente-e-prazos.md),
  ondas TK0–TK6 (blocos por cliente, prazo por ação, apagar as 27 tarefas da
  Tuva Plast depois da publicação). **No ar desde 2026-12-10** (`main`
  `3299921`, #48) e as 27 tarefas apagadas; falta alguém apertar "Adicionar às
  tarefas" na reunião da Tuva Plast para elas voltarem com os prazos certos.
- **Leads do Meta Ads (desde 2026-12-10)**: spec
  [`docs/specs/leads-meta.md`](docs/specs/leads-meta.md), ADR-0003 e contrato
  1.6.0. Anúncio → BRForms → Cloud Function `brformsWebhook` (primeiro backend,
  plano Blaze) → `fluxo_leads` com responsável por rodízio entre os 4 CEOs →
  aviso por template no WhatsApp (chip dedicado "Alertas VRA") só para
  qualificados, só para o responsável a partir do 11º do dia → aba Leads só
  para CEOs. Arquitetura validada em duas rodadas com o AISAC (fontes
  oficiais e threat model) e revisada pela "Sexta-feira"; decisões D1–D5 do
  usuário na §8 da spec. Ondas LD0–LD9 (MVP, ~23–28 h + 1 a 3 dias na Meta);
  LD10–LD14 na fase 2.
- **Leads no ar (2026-12-17)**: serviço no VPS (ADR-0004), webhook no BRForms,
  regras e aba Leads publicadas; envio manual do lead para o Kanban Comercial
  sem dado pessoal (#56, Hosting publicado); backup diário do Firestore no VPS
  (03:30, 14 dias) e ferramenta de recuperação (#58); **aviso no WhatsApp
  ligado** para os 4 CEOs (segredo `leads_env2`, teste real recebido); limpeza diária dos dados
  vencidos (#60, 04:00); formulário ajustado e leads de teste apagados.
- **Comercial integrado (2026-12-18, no ar)**: CEO exclui lead (#62); campo
  manual "Status" saiu da aba Leads (#63); cartão ganho vincula ou cadastra o
  cliente no Health Score, próximo passo com data vira tarefa da Julia e a CEO
  View mostra o funil do mês (#64); cartão ganho cria a tarefa
  "Onboarding — <empresa>" (#65). Contrato 1.9.0, regras inalteradas
  ([spec](docs/specs/comercial-integrado.md)).
- **Próximo passo**: uma semana de observação (LD9): leads chegando e aviso no
  WhatsApp. Trocar o token do webhook em meados de março de 2027. Ainda:
  alguém apertar "Adicionar às tarefas" na reunião da Tuva Plast.

### Roadmap (espelho de `docs/plan/implementation-waves.md`)

| Passo | Entrega | Status |
|------|---------|--------|
| S1 | Docs da Fase 1 e config do Claude Code commitados numa branch | ✅ |
| S2 | Cópia local dos dados; regras de contenção prontas (publicar só com confirmação); backup/PITR | 🟡 |
| S3 | Onda 0 | ✅ |
| S4 | Interfaces congeladas na spec (§9) | ✅ |
| S5 | Hospedagem: `public/`, Firebase Hosting com cabeçalhos, H01–H06, guarda-corpos da `main`, domínio `crm.somosvra.com.br` | ✅ |

| Onda | Entrega | Depende de | Paralela com | Status |
|------|---------|------------|--------------|--------|
| 0 | Fundação: tooling Node, Firebase CLI, emuladores, regras de contenção + C01–C11, CI | S1 | — | ✅ |
| 1 | Login, gate de sessão, "Sair", "Esqueci minha senha", autosave só com sessão | 0, S4 | 2, 4a | ✅ |
| 2 | Regras do Firestore completas + testes R01–R13 | 0, S4 | 1, 3, 4a | ✅ (publicada em 2026-11-18) |
| 3 | Pessoas dinâmicas, rotina por perfil, helper de escrita com auditoria, autosave só com alteração | 1 | 2, 4a | ✅ |
| 4a | Testes E2E E01–E08 (test-first) | 0, S4 | 1, 2, 3 | ✅ |
| 4b | Integração e cutover em produção | 2, 3, 4a | — | ✅ (2026-11-18) |

Identidade visual VRA ([spec](docs/specs/identidade-visual.md)):

| Onda | Entrega | Status |
|------|---------|--------|
| V1 | Tokens de cor, barra lateral verde, logo nova | ✅ |
| V2 | E2E 9/9 e prints claro/escuro, computador/celular (`junin-1`) | ✅ |
| V3 | Revisão independente (`junin02`) | ✅ |
| V4 | Correções de contraste, verde escuro `#1A4A09`, PR #20, merge | ✅ |
| V5 | Publicar o Hosting (com confirmação) | ✅ (2026-11-18) |

Kanban Comercial ([spec](docs/specs/kanban-comercial.md)):

| Onda | Entrega | Executor | Status |
|------|---------|----------|--------|
| K0 | Spec, contrato `Deal` (v1.1.0), plano | Manager | ✅ (#27) |
| K1 | Regras `fluxo_deals` + testes K01–K08 | `wk2` | ✅ (#29) |
| K2 | Tela Kanban Comercial (`public/index.html`) | `wk1` | ✅ |
| K3 | E2E KE01–KE10 (test-first) | `wk2` | ✅ (#30) |
| K4 | Integração, revisão, PRs e merge | Manager + `wk1`/`wk2`/`wk3` | ✅ (E2E 19/19) |
| K5 | Publicar: regras, depois Hosting (com confirmação) | Usuário confirma | ✅ (2026-12-03, `64f3d40`) |
| K6 | Proposta: oportunidade ganha vira cliente no Health Score | `wk1`, só com OK | ⏸ |

Social Media ([spec](docs/specs/social-media.md)) — Leva 1:

| Onda | Entrega | Executor | Status |
|------|---------|----------|--------|
| SM0 | Spec, contrato 1.2.0, plano | Manager | ✅ (#34) |
| SM1 | Regras `fluxo_sm_posts` / `fluxo_sm_reviews` (`isCeo()`) + SM01–SM10 | `wk2` | ✅ (#35) |
| SM2 | Tela Social Media — Produção (quadro, ficha, prazos, material, cobrança) | `wk1` | ✅ |
| SM4 | Aprovação (aba dos CEOs, fila, decisões, "mexeu, aprova de novo") | `wk1` | ✅ |
| SM3 | Calendário | `wk2` | ✅ |
| SM5 | E2E SE01–SE15 (test-first) | `wk2` | ✅ |
| SM6 | Integração, revisão, prints, PRs e merge | Manager + `wk1`/`wk3` | ✅ (E2E 34/34) |
| SM7 | Publicar: regras, depois Hosting (com confirmação) | Usuário confirma | ✅ (2026-12-03, da `72b651e`) |
| SM8–SM10 | Levas 2 e 3: Hoje + Dashboard + comentários; Clientes + meta; Ideias | — | ⏸ |

Semana do Cliente ([spec](docs/specs/semana-do-cliente.md)) — Leva 1:

| Onda | Entrega | Executor | Revisão | Status |
|------|---------|----------|---------|--------|
| CW0 | Spec aprovada, contrato 1.3.0, plano | Manager | `wk4` | ✅ (#39) |
| CW1 | Regras `fluxo_cw_profiles` / `fluxo_cw_weeks` + CW01–CW07 | `wk2` | `wk4` + auditor | ✅ (#40, não publicada) |
| CW2 | Base da aba: menu, semana, listeners por intervalo, painel, ficha | `wk1` | `wk4` | ✅ aprovada (PR da CW6) |
| CW3 | Rotina com "atrasado" e números da semana (gravação que junta) | `wk1` | `wk4` | ✅ aprovada (PR da CW6) |
| CW4 | Mês e "Copiar para IA" | `wk2` | `wk4` | ✅ aprovada (PR da CW6) |
| CW5 | E2E CWE01–CWE16 (test-first) | `wk2` | `wk4` | ✅ aprovada (PR da CW6) |
| CW6 | Integração, prints, PRs e merge | Manager + `wk1`/`wk3` | `wk4` (final) | ✅ (#41; E2E 50/50, regras 52/52) |
| CW7 | Publicar: regras, depois Hosting (com confirmação) | Usuário confirma | — | ✅ (no ar, `1318e32`) |
| CW10a–c | Leva 1.1: "Excluir" só CEO (regras, tela, E2E) | `wk2`, `wk1`, `wk2` | Manager | ✅ (E2E 53/53, regras 55/55) |
| CW10d | PR, merge e publicar (regras antes do Hosting) | Manager + usuário confirma | — | ✅ (no ar, `715e7d7`) |
| CW8–CW9 | Leva 2: objetivos e rotina editáveis; aviso no Dashboard e exportação | — | — | ⏸ |

Tarefas por cliente e prazos do plano ([spec](docs/specs/tarefas-por-cliente-e-prazos.md)):

| Onda | Entrega | Executor | Revisão | Status |
|------|---------|----------|---------|--------|
| TK0 | Spec, contrato 1.5.0, plano | Manager | — | ✅ (#47) |
| TK1 | Aba Tarefas em blocos por cliente + filtro | `wk2` | Manager | ✅ |
| TK2 | Prazos do plano de ação (data por ação, "adicionada" calculado) | `wk1` | Manager | ✅ |
| TK3a–b | Helper e E2E TKE01–TKE10 | `wk3`, `wk2` | Manager | ✅ |
| TK4 | Integração (+ RTK-08 pelo `wk3`), PR e merge | Manager | — | ✅ (#48, `3299921`) |
| TK5 | Publicar só o Hosting | Usuário confirma | — | ✅ (no ar, `3299921`) |
| TK6 | Apagar as 27 tarefas da reunião da Tuva Plast (com cópia) | Manager + usuário confirma | — | ✅ (2026-12-10) |

Leads do Meta Ads com aviso no WhatsApp ([spec](docs/specs/leads-meta.md)):

| Onda | Entrega | Executor | Revisão | Status |
|------|---------|----------|---------|--------|
| LD0 | Spec, ADR-0003, contrato 1.6.0, plano | Manager | — | ✅ (#50) |
| LD1 | Meta/WABA, chip, template, aceites, contas de Xavier e Rose (CEOs), payload real | Usuário + manager | Manager | 🟡 em andamento (2026-12-11): feitos (a) WABA e número cadastrados (status Pendente na Meta), (b) template enviado e em análise, usuário de sistema e token gerados, (c) aceite dos 4 CEOs em 2026-12-11 (relato do usuário; os registros ficam com ele), (e) aviso de privacidade publicado no formulário, (f) payload real capturado e formulário criado; (d) contas de Xavier e Rose criadas e com primeiro acesso feito em 2026-12-11 (papel `ceo`); falta só (g) clique real do anúncio |
| LD2 | Blaze, orçamento, teto, backup diário + restauração de teste (fecha o S2) | Manager + usuário | — | 🟡 Blaze substituído pelo VPS (ADR-0004); backup diário ligado e ensaio de recuperação ok (2026-12-17) |
| LD3 | XSS: escapes e ids seguros na leitura + E2E | Manager (pedido do usuário) | `code-reviewer` | ✅ (falta o PR; Hosting só quando o usuário decidir) |
| LD4 | Regras `fluxo_leads` + LR01–LR15 | `wk2` | Manager + auditor | ✅ (74/74 regras) |
| LD5 | Cloud Function `brformsWebhook` + LF01–LF32 + CI | `wk1` | Manager + revisão + threat model | ✅ (59/59; revisão e STRIDE feitos, D8 aplicada) |
| LD6 | Aba Leads + LE01–LE08 | `wk2` | Manager | ✅ (E2E 76/76) |
| LD7 | Integração, revisão, PR | Manager | — | ✅ (#53) |
| LD8 | Publicar regras, Hosting, secrets, serviço, TTL; teste real | Usuário confirma | — | ✅ no VPS (#54, #55, #57); limpeza própria no lugar do TTL (#60) |
| LD9 | Uma semana de observação | Manager + usuário | — | ⏳ |
| LD10–LD14 | Fase 2: reenvio, HMAC, oportunidade, paginação, CAPI | — | — | LD12 ✅ (#56); demais ⏸ |

Comercial integrado ([spec](docs/specs/comercial-integrado.md)):

| Parte | Entrega | Status |
|-------|---------|--------|
| A | Cartão ganho → cliente no Health Score; próximo passo → tarefa da Julia | ✅ (#64, no ar) |
| B | Funil do mês na CEO View | ✅ (#64, no ar) |
| C | Cartão ganho → tarefa de onboarding (RCI-15) | ✅ (#65, no ar) |

Frentes paralelas depois de S1–S5: **A** = Ondas 1 → 3 (`public/index.html`,
front-end, sessão principal), **B** = Onda 2 (regras do banco), **C** = Onda 4a
(testes E2E).

## Decisões

| Data | Decisão | Onde |
|---|---|---|
| 2026-11-16 | Firebase Authentication com e-mail e senha; perfis em `fluxo_users/{uid}` escritos só pelo console | ADR-0001 (proposed) |
| 2026-11-16 | Papéis `ceo` (2 pessoas) e `staff` (2 pessoas); sem papel admin separado — contas geridas pelo dono do projeto no console | Spec §1 |
| 2026-11-16 | `personId` = valor atual de `Task.owner` (`Bruno`, `Julia`, `Vinicius`), para não migrar dados | Spec §1 |
| 2026-11-16 | Contrato de dados em OpenAPI 3.1 só com `components` (o app não tem API HTTP própria) | `contracts/openapi.v1.yaml` |
| 2026-11-16 | Regras de contenção provisórias antes do login, compatíveis com o app atual e com o formato da Fase 1 | Spec §5.3 |
| 2026-11-16 | Emuladores e testes sempre com o projeto `demo-fluxo` (isolado da produção) | Spec §9.2 |
| 2026-11-16 | Firebase Hosting (gratuito) publicando só `public/`; cabeçalhos AISAC no `firebase.json`; CSP rígida em Report-Only até refatorar os handlers inline | ADR-0002, spec de hospedagem |
| 2026-11-16 | Nenhum plano pago por enquanto (Firebase Spark, GitHub Free) | Decisão do usuário |
| 2026-11-16 | Supabase avaliado e adiado: reavaliar no ADR da Fase 2 (quando o modelo de dados for refeito); agora atrasaria o fechamento do banco | Conversa de 2026-11-16 |
| 2026-11-16 | 4ª pessoa: Luiza (`staff`, `routine_Luiza`) | Spec §1 |
| 2026-11-16 | gitleaks: exceção só da regra `generic-api-key` só em `tests/fixtures/users.json` (senhas fictícias do emulador), via `[[rules.allowlists]]` — sintaxe do gitleaks 8.24 | `.gitleaks.toml`, issue #2 |
| 2026-11-16 | `.firebaserc` com `default: demo-fluxo`; produção só pelo alias `prod` | `.firebaserc` |
| 2026-11-16 | Mensagens de commit e títulos de PR em inglês (AISAC git-workflow); docs e UI seguem em pt-BR | — |
| 2026-11-17 | Repositório público (Actions gratuito) e `main` protegida por ruleset do GitHub | Decisão do usuário; `AGENTS.md` |
| 2026-11-18 | Cutover no plano gratuito com cópia local fresca como ponto de volta (sem backup agendado/PITR no Spark); backup diário pelo GitHub Actions logo depois — esperar deixaria o banco aberto, risco maior | Decisão AISAC; how-to passo 1 |
| 2026-11-18 | Política de senha do Auth: modo "exigir", mínimo 10 caracteres | Console; how-to passo 2 |
| 2026-11-18 | Perfis `fluxo_users` criados pelo MCP do Firebase (create-only, ID = UID lido do Auth), com confirmação do usuário em cada gravação | Conversa do cutover |
| 2026-11-18 | Regras completas publicadas antes do primeiro acesso de Júlia, Vinicius e Luiza (perfis iguais ao do Bruno, já testado; o reset de senha não depende das regras) | Decisão do usuário |
| 2026-11-17 | Exclusivo de CEO é só a tela CEO View; o conteúdo dela (tarefas por pessoa) a equipe já vê em Tarefas, Agenda Semanal e Kanban → sem mudança nas regras | Resposta do usuário; spec §3.4 |
| 2026-12-03 | Kanban Comercial com um documento por oportunidade (`fluxo_deals/{dealId}`, id `crypto.randomUUID()`), mesmo envelope e mesmo padrão de `fluxo_clients`; contrato 1.1.0 (aditivo) | Spec kanban-comercial §3.1 |
| 2026-12-03 | Padrões adotados sob delegação (revisáveis): todo membro vê, edita e exclui oportunidades; etapas Lead → Qualificação → Reunião → Proposta → Negociação → Ganho/Perdido; um valor só, sem recorrência | Spec kanban-comercial §8 |
| 2026-12-03 | Social Media: posts de clientes **e** da própria VRA; arquivos no Google Drive (só o link); sem publicação automática; aprovação por **qualquer um dos CEOs**, e a Júlia aprova os próprios posts; aba de aprovação separada, só para CEOs | Respostas do usuário; spec social-media §1 |
| 2026-12-03 | Decisão de aprovação em documento próprio (`fluxo_sm_reviews`) que só CEO grava; a coluna "Aprovado" é derivada da decisão da mesma `revision` do post (editar conteúdo tira a aprovação) | Spec social-media §3.1, §4.2 |
| 2026-12-03 | Prazos por etapa calculados da data de publicação e do formato (dias corridos), não gravados; Leva 1 = Produção, Calendário, Aprovação e pedido de material; Hoje/Clientes/Ideias depois | Conversa com o usuário; spec social-media §2.3, §4.4 |
| 2026-12-07 | Semana do Cliente: nome dado pelo usuário; resumo por copiar e colar na IA que a pessoa quiser (sem chave paga); rotina como checklist marcado à mão; todos veem e preenchem; 3 objetivos fixos, com espaço para novos | Respostas do usuário; spec semana-do-cliente §1 |
| 2026-12-07 | Uma semana de cliente por documento, id `<segunda>_<clientId>` (lê todos os clientes de um mês por intervalo de id, sem ler a coleção inteira); gravação parte do estado mais recente e troca só o que mudou; ninguém apaga | Spec semana-do-cliente §3.1, §3.3 |
| 2026-12-07 | Padrões aprovados: aba depois da Social Media; semana pertence ao mês da quinta-feira; custo de "Ser mais conhecido" por mil alcançadas; 12 itens de rotina da aba "Rotinas"; clientes do Health Score | Aprovação do usuário; spec semana-do-cliente §8 |
| 2026-12-10 | Leads do Meta: recebedor em Cloud Functions 2nd gen no **plano Blaze** (substitui "nenhum plano pago" para o Firebase), com orçamento, alertas R$ 20/R$ 50, teto nas Functions, backup diário e conta de serviço dedicada sem chave | Decisão do usuário (D1); ADR-0003 |
| 2026-12-10 | Aviso de lead no WhatsApp oficial: chip novo dedicado; template pedido como utility uma vez (se virar marketing, aceita até ~1.000 leads/mês); só lead qualificado; 4 CEOs com aceite por escrito; todo lead nasce com responsável; acima de ~10 qualificados/dia, só o responsável | Decisões do usuário (D2–D4); spec leads-meta §8 |
| 2026-12-10 | `fbclid` só se a CAPI estiver no plano de 3 meses, com 90 dias de retenção e TTL; UTMs e ids de campanha 12 meses com o lead | Decisão do usuário (D5); spec leads-meta RLD-70–71 |
| 2026-12-10 | Padrões do manager (revisáveis): rodízio decidido na chegada, troca automática para "só o responsável" no 11º qualificado do dia, aba Leads só para CEOs | Spec leads-meta §8 (P1–P5) |
| 2026-12-10 | 6 pessoas no Fluxo: CEOs Bruno, Júlia, **Xavier** e **Rose** (novos); equipe Vinicius e Luiza. Leads só para os 4 CEOs, rodízio nessa ordem; `fbclid` guardado desde o lançamento (CAPI até março de 2027) | Respostas do usuário (D6, Q1–Q3); spec leads-meta §8 |

## Questões em aberto

Detalhes e propostas na spec, §8.

- ~~Q1~~ — resolvida: Luiza.
- ~~Q2~~ — resolvida: Hostinger hoje → Firebase Hosting (`crm.somosvra.com.br`).
- ~~Q3~~ — padrão adotado: a equipe pode excluir clientes (R13).
- ~~Q4~~ — resolvida: e-mails pessoais (Gmail) nas 4 contas.
- **Q5** — "Manter conectado" opcional para computador compartilhado?
- ~~Q-K1~~ — resolvida: a segunda aba é a de Social Media.
- **Q-S1 a Q-S7** (Social Media) na spec, §8, com padrões adotados; a mais
  importante é validar os prazos por formato (§4.4) com Luiza e Júlia. Outras do Kanban Comercial (Q-K2 a Q-K6) na
  spec, §8, com padrões adotados.
- **Q-CW1 a Q-CW8** (Semana do Cliente) na spec, §8, aprovados como padrão;
  a conferir com a equipe: os textos dos 12 itens da rotina (§4.4).
- ~~Q6~~ — padrão adotado: Bruno e Júlia compartilham `routineId: routine`.

## Riscos conhecidos

- **CEO View só de interface**: as regras não usam `role`; todo membro ativo
  lê os mesmos dados (spec §3.4). Aceito em 2026-11-17: o usuário respondeu
  que só a tela CEO View é de CEO, e o conteúdo dela a equipe já vê nas outras
  telas. Dado novo exclusivo de CEO exige documento próprio com regra por `role`.
- **Última gravação vence em `fluxo/tasks`** (documento único): edição
  offline de uma pessoa pode sobrescrever a de outra ao reconectar. Fase 2.
- **Semana do Cliente: dados órfãos e ids fora do padrão** (auditoria da CW6):
  ninguém apaga fichas e semanas (Q-CW7), então as de um cliente apagado do
  Health Score ficam no banco (o painel mostra "(cliente removido)"). Um
  cliente cujo id não passe em `^[A-Za-z0-9_-]{1,64}$` não aparece na aba, e
  sem aviso. Hoje não acontece: todo id do Health Score é numérico (`hsId()`).
- ~~Banco aberto em produção~~ — **encerrado no cutover de 2026-11-18**:
  regras completas no ar; sem login, leitura e escrita recebem 403. (Histórico:
  totalmente aberto até 2026-11-16; regras de contenção de 2026-11-16 a
  2026-11-18, com leitura ainda pública.)
- ~~Sem recuperação de dados~~ — desde 2026-12-17 há exportação diária no VPS
  (14 dias) e cópia semanal do servidor pela Hostinger. A recuperação foi
  testada no emulador e, com o backup real, só em ensaio (leitura).
- **Token do webhook no log do Traefik** (aceito em 2026-12-17): o access log
  registra a URL com `?token=`, e o token atual também apareceu num print no
  chat. Quem o tiver só consegue enviar lead falso. Trocar a cada 90 dias.
- **Documento único para tarefas e reuniões**: gravações quase simultâneas se
  sobrescrevem (a última vence) e há o limite de 1 MiB por documento. Resolvido
  na Fase 2.
- ~~Ordem do cutover~~ e ~~autoria só confiável depois da Onda 2~~ — superados
  no cutover de 2026-11-18 (app antes das regras; `updatedBy == request.auth.uid`
  garantido pelas regras completas).
- **Exceção de SCA até 2026-12-31** (`scripts/audit-gate.mjs`): alerta high
  GHSA-fc5q-39xc-vjpf (`picomatch` <= 4.0.7, ReDoS) só no tooling de testes
  (vitest/vite, node-gyp/re2 do `firebase-tools`); sem versão corrigida em
  2026-11-17 e o "fix" do npm rebaixaria o vitest de 5 para 3. O CI segue
  falhando em qualquer outro high/critical; quando sair o `picomatch` corrigido
  (Dependabot), remover a exceção.
- **`tar` forçado para 8.1.0 via `overrides` (2026-12-03)**: 18 alertas high
  do `tar` <= 8.0.1 vindos só do `firebase-tools` (que, até a 15.38.0, ainda
  pede `tar ^7`, sem 7.x corrigida). O `firebase-tools` só usa o `tar` para
  criar o pacote do deploy de App Hosting (não usado aqui); `test:rules`,
  `test:hosting` e `test:hooks` verdes com a 8.1.0. Quando o `firebase-tools`
  passar a pedir `tar` >= 8.0.2, remover o override. `cross-spawn` e
  `websocket-driver` corrigidos no lockfile (`npm audit fix`, sem major).
- **Dependências de desenvolvimento**: 14 vulnerabilidades moderadas
  transitivas do `firebase-tools` (16/11/2026), aceitas por serem só tooling
  local/CI sem entrada não confiável; o CI falha em high/critical e o Dependabot
  propõe atualizações semanais. O `grpc-js` vulnerável dos testes foi forçado
  para 1.14.7 via `overrides`.
- **gitleaks-action**: grátis para conta pessoal; se o repositório for para uma
  organização, passa a exigir o secret `GITLEAKS_LICENSE`.
- **Hooks são guarda-corpo, não cofre**: `protect-secrets` não enxerga leitura
  indireta (grep recursivo, globs); a proteção real é não manter segredo no repositório.

## Próximas fases (sem spec ainda)

- **Fase 2** — um documento por tarefa/reunião: elimina sobrescrita, permite
  regras por item (equipe edita só o que é seu) e histórico.
- Evoluções: App Check, login com Google, tela de administração de usuários
  (Cloud Functions + Admin SDK).

## Diário de sessões

### 2026-12-18 — Exclusão de lead e comercial integrado

- Aba Leads: botão "Excluir lead" com confirmação, dentro do lead (#62); o
  campo manual "Status" saiu da tela, porque não conversava com o resto (#63).
- Cartão ganho pode vincular ou cadastrar um cliente no Health Score; o próximo
  passo com data gera tarefa da Julia; funil do mês na CEO View (#64).
- Cartão que passa a Ganho cria "Onboarding — <empresa>" para a Julia, uma por
  cartão; sair de Ganho ou excluir remove a pendente (#65, RCI-15).
- Só ações feitas na própria sessão disparam a integração. Cartões que já
  estavam em Ganho não ganham tarefa de onboarding.
- [Spec](docs/specs/comercial-integrado.md), contrato 1.9.0, regras
  inalteradas. Hosting publicado a partir da `main` `11fea3b`, CI verde.
- Um teste repetido (mesmo contato em menos de 24 h) não avisa no WhatsApp: é a
  trava `duplicate_contact`, não falha.

### 2026-12-17 (tarde e noite) — Leads no ar, envio ao Kanban e backup

- Serviço instalado no VPS (Swarm + Traefik), `leads.somosvra.com.br`, webhook
  no BRForms; teste real criou o lead em produção. Regras e aba Leads publicadas.
- Botão "Enviar para o Kanban" (#56): o cartão abre sem dado pessoal; regras
  inalteradas; Hosting publicado.
- Permissões da imagem Docker (#57): um `umask 077` no servidor derrubava o
  serviço.
- Backup diário instalado (conta `leads-backup`, só leitura) e `restore-cli`
  (#58); ensaio no backup real leu as 9 coleções.
- Limpeza diária (RLD-75, #60) instalada no lugar do TTL; 1ª execução sem nada
  a apagar.
- WhatsApp: modelo `novo_lead_qualificado` ativo (utilidade), pagamento
  cadastrado, configuração no segredo `leads_env2`; mensagem de teste recebida.
- O console web da Hostinger ficou em tela preta; o acesso passou a ser por SSH
  com chave, do PC do usuário.

### 2026-12-17 — Leads sem Blaze: serviço no VPS (ADR-0004)

- O Blaze segue bloqueado (erro `OR_BACR2_59`; contas de faturamento encerradas
  à espera de pré-pagamento de R$ 170). O usuário escolheu rodar o mesmo código
  em um stack Docker Swarm no VPS da Hostinger, atrás do Traefik existente, com a chave em Docker secret (RLD-96).
- Branch `feat/ld9-vps-ingest`: ADR-0004, `functions/src/server.ts` (corpo lido só
  depois do token), modelos em `deploy/vps/` e exportação diária por leitura em
  `functions/src/backup/` (substitui o backup gerenciado). Funções 67/67, regras 74/74.
- Antes de instalar no VPS: confirmar se a organização deixa criar a chave da
  conta de serviço; TTL no plano gratuito (se não valer, job de limpeza);
  restauração de teste do backup. Nada foi instalado nem publicado.

### 2026-12-11 — LD1 em andamento: Meta, formulário e qualificação

- LD4–LD6 feitos pelos workers e integrados na `feat/ld7-leads-integration`
  (regras 74/74, função 59/59, hooks 46/46, hosting 6/6, E2E 76/76).
  Revisão de código e STRIDE da função geraram correções (config de aviso
  isolada, Unicode, `{{2}}` canônico, `null` em respostas) e a decisão D8
  (teto diário de avisos, sem reaviso em 24 h, função com concurrency 8).
  Pré-requisitos do LD8: filtro de exclusão do log de requisições do Cloud Run
  (o token vai na URL), `CONTACT_HMAC_KEY`, backup e teste de restauração.

- LD3 publicada (PR #51, `main` `041be90`, Hosting no ar com o mesmo arquivo da `main`).
- Usuário retomou a parte da Meta. Feito com ele: conta do WhatsApp Business com
  o número do chip parado (status Pendente), template `novo_lead_qualificado`
  como utility (em análise), app `Fluxo Alertas`, usuário de sistema
  `fluxo-alertas` e token só com `whatsapp_business_messaging`, guardado por
  ele (nunca no chat).
- Formulário "Diagnóstico VRA" criado no BRForms. Payload real capturado em
  webhook.site com dados de teste (removido depois). Descobertas: as chaves de
  `answers` são o texto inteiro da pergunta; não há campo de e-mail; o
  webhook só manda `events: ["lead"]`, a ação "evento Meta" da aba Lógica não
  aparece nele.
- Decisão D7: a função decide quem é qualificado pelas respostas (faturamento a
  partir de R$ 40 mil, sem as respostas fracas de momento e de início).
  Spec RLD-10, LF24–LF28, contrato e fixtures fictícias em
  `tests/fixtures/brforms/`.
- Aviso de privacidade publicado no formulário; aceite dos 4 CEOs (só a data aqui).
- Pendências do formulário (do usuário): faixas de faturamento sobrepostas
  (20–50, 40–80, 50–100) e perguntas obrigatórias.

### 2026-12-10 (fim da noite) — LD3: endurecimento contra XSS

- Usuário pausou tudo que é fora da sessão (Meta, Blaze, contas, workers) e
  pediu a LD3 aqui. Feito pelo manager na branch `fix/ld3-xss-hardening`:
  escapes em 7 pontos (2 da spec, 5 achados na varredura e nos E2E), datas
  só formatadas se válidas, link do Meet só `http(s)`, prioridade como
  classe só com valor conhecido, ids validados na leitura (número nas
  listas, texto seguro na rotina) no banco e no cache local.
- Revisão independente (`code-reviewer`): 2 bloqueantes (`hsFmtDate` cru em
  contratos/pagamentos/CS; duração crua no relatório) e 6 menores, todos
  corrigidos; XE02b conferido falhando com o código antigo.
- Regras 55/55, E2E 68/68; validador sobre os backups locais: 306 itens, 0
  descartados. Nada publicado.

### 2026-12-10 (noite) — Leads do Meta Ads: validação, spec e ondas

- Pedido do usuário: validar com o AISAC a arquitetura "anúncio Meta →
  BRForms → webhook → Firestore → aviso interno no WhatsApp". Rodada 1: 4
  pesquisadores (Firebase/custos, Workers e alternativas, WhatsApp,
  BRForms/Meta) e o `threat-modeler`. Rodada 2: resposta ponto a ponto às 5
  ponderações da "Sexta-feira", com mais 2 pesquisadores. Achados que mudaram
  o desenho: backup agendado e PITR exigem o Blaze; no Spark um ataque de
  volume derruba o CRM; utility dentro da janela é cobrada desde 2026-10-01;
  alerta interno pode ser recategorizado como marketing; `created_at` do
  BRForms é UTC.
- Decisões D1–D5 do usuário (tabela de Decisões acima). Manager escreveu spec,
  ADR-0003, contrato 1.6.0 e ondas LD0–LD14 na branch `docs/leads-meta-spec`
  (worktree `ld-spec`). Nada em produção.

### 2026-12-10 — Tarefas por cliente e prazos do plano: spec e ondas

- Pedido do usuário: (1) aba Tarefas separada por cliente; (2) "Adicionar às
  tarefas" do plano de ação respeitar o prazo de cada ação (hoje põe tudo no
  dia em que clicou); (3) apagar "as 25 tarefas". Delegação de aprovações dos
  workers por 8h.
- Lido em produção (só leitura, MCP): `fluxo/tasks` tem **28** tarefas, 27 da
  reunião da Tuva Plast (`fromMeetingId` 1796917430740349) e 1 do Bruno sem
  cliente. O plano da reunião tem as 27 ações com `added: true`; `c.tasks`
  vazio (a migração legada não recria nada).
- Achado no código: apagar uma tarefa do plano não a devolve ao plano (o
  `added` fica `true`). A spec troca por "adicionada = a tarefa existe", o que
  também permite readicionar as 27 com o prazo certo depois do item 3.
- Decisões do usuário: apagar as 27 da Tuva e manter a do Bruno; blocos por
  cliente + filtro; prazo sem data → dia em que adicionou; prazo vencido →
  mantém a data.
- Execução: `wk2` TK1 (blocos) e TK3b (E2E), `wk1` TK2 (prazos), `wk3` TK3a
  (helper) e a correção RTK-08. O manager leu cada diff antes de aprovar o
  commit. Os workers estavam com sandbox somente leitura: cada `apply_patch` e
  cada `git commit` chega ao manager como pedido delegado. Na primeira tentativa
  `wk2` e `wk3` acharam que não podiam editar, e o `wk1` pediu permissão ampla
  (vai para o terminal do usuário, que aprovou sem querer; as edições dele
  continuaram chegando ao manager). Na próxima rodada, dizer isso já na tarefa.
- Integração: os E2E TKE01/TKE04 acharam que a aba Tarefas não se redesenhava
  quando tarefas ou clientes chegavam do banco (já era assim antes); virou o
  RTK-08. Depois: TKE 10/10, E2E inteiro 63/63, regras 55/55, prints claro e
  escuro conferidos.
- TK5/TK6 (com confirmação do usuário, depois de ele olhar em localhost):
  Hosting da `main` `3299921` (sha256 do domínio = `main`). Em seguida, cópia
  de `fluxo/tasks` em `backups/fluxo-tasks-2026-12-10T20-08-13Z.json` (28
  tarefas; a id 4 tinha sido concluída às 20:08 UTC) e gravação pelo MCP com
  pré-condição no `updateTime` lido: 27 apagadas (ids 2–28), fica a id 1.
  `updatedBy` = uid do Bruno. `fluxo_clients/1791228944651826` intocado
  (as 27 ações voltam como pendentes pelo RTK-14).

### 2026-12-08 — Semana do Cliente: botão "Excluir" (Leva 1.1)

- Pedido do usuário: "um botão para excluir na Semana do Cliente; lá só dá
  pra adicionar". Respostas: excluir = tirar da lista (histórico fica, dá
  para trazer de volta); só os CEOs, com a regra do banco garantindo.
- Como as regras não leem dentro do JSON, a ficha ganhou `active` de topo
  (spec §3.1.1, §5.2.1; contrato 1.4.0). A leitura passou a ignorar o
  `active` do JSON, senão a equipe conseguiria "excluir" sem a regra ver.
  Efeito aceito: fichas paradas antes pelo "Parar de acompanhar" voltam a
  aparecer (produção não foi conferida: o MCP do Firebase não conectou).
- Execução: `wk2` regras + CW08–CW10 (com prova de que o teste pega o erro)
  e E2E CWE14/CWE17–CWE19; `wk1` a tela. O manager revisou cada diff e rodou
  tudo de novo: regras 55/55; E2E 53/53 (uma rodada teve o SE08, da Social
  Media, com `page.goto` em timeout; passou 3/3 sozinho e na suíte seguinte).
  Prints conferidos (CEO vê "Excluir", equipe não).
- CW10d: PR #45 com CI verde, squash merge (`715e7d7`), CI da `main` verde.
  Publicado com confirmação do usuário: regras primeiro (sem login, 403 em
  `fluxo_cw_profiles` e `fluxo_cw_weeks`), depois o Hosting.
  `crm.somosvra.com.br` e `fluxo-app-59174.web.app` servem o mesmo sha256 do
  `public/index.html` da `main`.

### 2026-12-07 — Semana do Cliente: conversa, spec e ondas

- O usuário pediu uma aba nova a partir da planilha "[Contribuição]
  Acompanhamento geral clientes tráfego" (lida pelo conector do Google
  Sheets): aba "Rotinas" (o que o cliente recebe e o que a agência faz de
  segunda a sexta, mais o texto para o ChatGPT) e abas por cliente (ficha por
  objetivo e, por mês, blocos Seguidores / Mensagens / Ser mais conhecido com
  semanas 1–5). Viabilidade confirmada antes de projetar.
- Respostas do usuário: nome "Semana do Cliente"; copiar e colar na IA;
  rotina marcada pela pessoa; todos veem e preenchem; objetivos fixos com
  opção de acrescentar depois. Delegação de 24h; workers `wk1`, `wk2`, `wk3`
  (Codex) e `wk4` (Claude Code, revisor de toda entrega). A sessão do
  terminal do usuário é o manager (o hook a tinha chamado de `wk4`).
- Escritos pelo manager numa worktree a partir da `origin/main` (a pasta
  principal estava na `6acdc40`, atrasada): `docs/specs/semana-do-cliente.md`
  (RCW-01–RCW-29, regras, CW01–CW07, CWE01–CWE16), contrato 1.3.0 e ondas
  CW0–CW9. **Aprovado pelo usuário** com os padrões da §8.
- Revisão do `wk4` na CW0: 2 bloqueantes corrigidos na spec (gravação da
  semana por transação sobre a versão do servidor, controles desabilitados até
  a resposta do servidor, marcar grava o estado e não inverte, nada pendente
  sem internet; `validity.badInput` nos campos numéricos) e as sugestões
  adotadas (domingo = 7, sem atrasado antes do `startedAt`, `cwMoney`,
  listener de semanas ao abrir a página, E2E CWE15–CWE16 e asserts extras).
- CW0 aprovada pelo `wk4` na 3ª rodada (RCW-28: mudar só o estado de
  carregamento acontece na hora, mesmo com modal aberto; com `silentError`, o
  `permission-denied` não mostra "fica só neste navegador") e mesclada (#39).
- CW1 (`wk2`, ajustes do `wk3`): o CW03 passou a usar `setDoc` (o `updateDoc`
  herdava o `updatedBy` do documento semeado, e o teste não provava nada);
  52/52 no emulador e no CI; aprovada pelo `wk4` e mesclada (#40). Regras
  **não publicadas** (CW7).
- CW2 aprovada pelo `wk4` sem bloqueantes. Ajustes para o commit seguinte: não
  zerar `cwRangeReady` no evento `offline` (a §3.3 foi reescrita: a prontidão
  efetiva é `cwRangeReady && navigator.onLine`) e tirar o
  `includeMetadataChanges` do listener de fichas. A RCW-20 ganhou a mensagem
  do limite de 20 objetivos.
- CW5 reprovada na 1ª revisão: o CWE14 não provava "volta com a ficha antiga",
  e o CWE10 não provava a volta à sub-aba Semana. Na integração (main + CW2 +
  CW5), o E2E deu 40 passed: os CWE da CW2 já passam contra a tela real.
- Falso positivo do `secrets-guard` do AISAC: a regra "key file" leu a
  propriedade de tecla dos handlers de teclado (texto terminado em `.key`),
  dentro de um heredoc que editava o `index.html`, como se fosse um arquivo
  de chave. Por decisão do usuário, edições desse tipo passam a usar a
  ferramenta normal de edição de arquivo (`apply_patch` no Codex, Edit no
  Claude Code); a trava não foi alterada.
- CW3 (`wk1`) aprovada pelo `wk4`; o `wk3` voltou aos textos originais da
  barra de sincronização, que a CW3 tinha mudado sem a spec pedir. CW5
  aprovada na 2ª revisão, com um ajuste do `wk3` (o texto "atrasado" é
  conferido no `<label>` da caixa; a §9 ficou explícita). CW4 (`wk2`)
  aprovada; na integração, a linha do mês ganhou um botão no rótulo (a
  tabela continua tabela para o leitor de tela), e o "Copiar para IA" fica
  desabilitado enquanto a semana carrega (RCW-12a e RCW-25 atualizadas).
- CW6, integração (`integ/clientweek`): `test:e2e` 50/50, `test:rules`
  52/52, `test:hooks` 46/46, `test:hosting` ok; `firestore-rules-auditor`
  sem bloqueantes (as notas foram para os riscos e a §6). 48 prints
  claro/escuro (1920/1440/1366/390) e mais 5 de celular depois de dois
  ajustes de CSS (FAB desabilitado apagado; rótulo da semana numa linha só).
  Aprovação final do `wk4`; PR #41 com CI verde e squash merge.
- Usuário viu a aba no servidor local (emuladores, dados fictícios) e pediu
  explicação simples da rotina × números, do custo e do "Copiar para IA";
  depois confirmou a publicação ("Pode subir pro ar").
- CW7: da `main` `1318e32` com CI verde, regras publicadas primeiro (só
  acréscimo das duas coleções; conferidas no ar pelo MCP, iguais à `main`;
  sem login, 403 em `fluxo_cw_profiles` e `fluxo_cw_weeks`), depois o
  Hosting. `crm.somosvra.com.br` e `fluxo-app-59174.web.app` servem o mesmo
  sha256 do `public/index.html` da `main`, com a aba nova e os cabeçalhos de
  segurança.

### 2026-12-03 (tarde) — Social Media: conversa, spec e ondas

- Conversa antes de projetar (pedido do usuário): aba de Social Media "parecida
  com o Notion". Respostas: posts de clientes e da VRA; quem mais usa são Luiza
  e Júlia, que hoje se organizam pelo WhatsApp; aprovação pelos CEOs (qualquer
  um; a Júlia aprova os próprios posts); aba de aprovação separada; o prazo
  estoura **na produção**, por começar em cima da hora e por esperar o cliente.
- Escritos pelo manager: `docs/specs/social-media.md` (RS-01–RS-37, regras com
  `isCeo()`, testes SM01–SM10 e SE01–SE15), contrato 1.2.0 e ondas SM0–SM10
  (nome com "SM" para não confundir com os pré-requisitos S1–S5 da Fase 1).
- Execução: SM1 (`wk2`) com auditoria sem bloqueantes e casos extras do `wk3`
  (CEO desativado apagando, `role` ausente/array/maiúsculo; cabeçalho do
  `firestore.rules` atualizado); SM2 e SM4 (`wk1`); SM3 calendário e SM5 E2E
  test-first (`wk2`).
- Aprovações: comandos `python3 - <<'PY'` e scripts `node` longos são "opacos"
  e vão sempre para o terminal do usuário, mesmo com delegação — travaram os
  workers duas vezes. A partir da SM4, as tarefas pedem edição pela ferramenta
  normal (apply_patch), que chega legível ao manager.
- Integração achou: (1) com os 2 itens novos, o menu de CEO não cabia em
  1280×720 e o "Sair" ficava inalcançável (E06) → barra lateral rola no
  computador e fica compacta até 820 px de altura (876 → 676 px); (2) corrida
  no pedido de ajuste (post gravado antes da decisão) → decisão primeiro e
  status atualizado com a ficha aberta (SE08). Revisão independente sem
  bloqueantes; corrigidos Enter no material salvando a ficha, material digitado
  perdido, descarte sem perguntar, revisão medida contra a ficha ao abrir,
  Publicado sem subir `revision`, acessibilidade do calendário e detalhes.
- Perfis de produção conferidos pelo MCP (só leitura): Bruno e Júlia `ceo`
  ativos; Luiza e Vinicius `staff`.
- Publicação (SM7), com o "pode fazer" do usuário, de uma cópia limpa da
  `main` `72b651e` (CI verde): regras primeiro (só acréscimo: `isCeo()`,
  `fluxo_sm_posts`, `fluxo_sm_reviews`; conferidas pelo MCP), depois o
  Hosting. Sem login: 403 em `fluxo_sm_posts`, `fluxo_sm_reviews` e
  `fluxo_deals`. `crm.somosvra.com.br` e `fluxo-app-59174.web.app` com o mesmo
  sha256 do `public/index.html` da `main`; cabeçalhos de segurança iguais.

### 2026-12-03 — Kanban Comercial: spec e ondas (manager + wk1/wk2/wk3)

- Pedido: duas abas novas; a primeira é um kanban comercial abaixo de "Agenda
  Mensal". Spec, contrato e ondas pelo manager; execução pelos workers Codex
  (`wk1` GPT-6.2-Sol high: tarefas que cruzam várias partes; `wk2` GPT-6.1
  Terra medium: tarefa mastigada; `wk3` GPT-6-Luna high: só ajustes pequenos).
- Escritos: `docs/specs/kanban-comercial.md`, contrato 1.1.0 (`Deal`,
  `DealDocument`), ondas K0–K6 no plano.
- CI travado por alertas novos em dependências só de teste (`cross-spawn`,
  `websocket-driver`, `tar`): corrigidos no lockfile e `tar` forçado para
  8.1.0 via `overrides` (#28). Uma exceção datada no gate de SCA foi
  **bloqueada pelo classificador do Claude Code** (afrouxar checagem de
  segurança é decisão do usuário); a correção real dispensou a exceção.
- K1 (`wk2`): regra de `fluxo_deals` igual à §5.2 e K01–K07; auditoria
  (`firestore-rules-auditor`) sem bloqueantes; `wk3` acrescentou os casos que
  ela sugeriu (update por não membro, id no limite). 37/37.
- K2 (`wk1`): tela inteira num passe; revisão independente (`code-reviewer`)
  sem bloqueantes; correções pelo `wk1`: cartão `div role=button` (arrasto
  HTML5 não começa em `<button>` no Firefox), sem redesenho no meio do arrasto
  nem com snapshot igual, Esc global, `aria-pressed`, foco de volta ao cartão,
  `closedAt` de reserva (spec §4.1 ajustada) e `disableWarnings` no emulador
  do Auth (o aviso do SDK cobria o "Sair" e quebrava o E06).
- K3 (`wk2`): KE01–KE10 test-first (falharam pelo motivo certo); `wk3`
  ajustou o KE05 (coluna fora da tela em 1280 px) e o KE09 (moeda sem
  centavos). Integração: **19/19**.
- Servidor local da 5500 (pedido pelo usuário no começo da sessão) desligado
  para os E2E: ele servia a pasta principal, que está numa `main` antiga.
- Prévia para o usuário com os emuladores (`?emulator=1`, contas da fixture,
  8 oportunidades fictícias). Pedido dele: tirar a barra de rolagem
  horizontal do quadro → colunas dividem a largura (7 a partir de 1440 px, 4
  de 1024 a 1439, 2 de 769 a 1023; celular desliza), feito pelo `wk3`, medido
  em 5 larguras, RNC-03 da spec ajustada (#32). E2E 19/19.
- K5 com o "sim" do usuário: regras de produção lidas antes pelo MCP (iguais
  às da `b71dd70`; diferença = só o bloco `fluxo_deals`), `firebase deploy
  --only firestore:rules --project prod` e depois `--only hosting`, da `main`
  `64f3d40` com CI verde. Conferido: regras no ar com `fluxo_deals`; sem login,
  leitura de `fluxo_deals`, `fluxo/tasks`, `fluxo_clients`, `fluxo_users` e
  escrita anônima → 403; `crm.somosvra.com.br` e `web.app` com o mesmo sha256
  do `public/index.html` da `main`; cabeçalhos de segurança intactos.

### 2026-11-18 (tarde) — identidade visual VRA (manager + juninhos)

- Pedido: trocar preto/cobre/branco por creme `#FAFAF4`, laranja `#D9540D` e
  verde `#29710E`, e usar a logo nova. Logo extraída da arte do usuário com
  Python puro (alfa pelo canal azul), em laranja e creme, 617×389, base64.
- V1 (manager): tokens nos dois temas, barra lateral verde com item ativo em
  pílula creme, `--calm` = verde da marca, `--calm-soft`.
- Regra nova do usuário: execução vai para os workers Codex (`junin-1`,
  `junin02`); spec e ondas ficam com o manager.
- V2 (`junin-1`): E2E 9/9; 38 prints. V3 (`junin02`): três falhas de
  contraste → corrigidas por ele (`--accent-text`, `--text3`, `--vra-dim`,
  neutros e sombras esverdeados), conferidas pelo manager (`195da92`).
- Usuário viu os prints e não gostou do verde `#29710E`: trocado pelo verde
  escuro `#1A4A09` em todo o tema claro (`junin02`, conferido).
- Usuário aprovou o visual: PR #20 com squash merge (`07cccfb`), CI verde na
  `main`, `firebase deploy --only hosting --project prod` a partir desse
  commit; `crm.somosvra.com.br` e `web.app` entregam o mesmo sha256 do
  repositório.
- Achado anterior, fora do escopo: CEO View no celular com os nomes das
  pessoas sobrepostos (`.ceo-people` sem quebra de linha no mobile). Corrigido
  depois pelo `junin-1` (onda C1, branch `fix/ceo-view-mobile`): grade de 2
  colunas só no celular; E2E 9/9 e prints claro/escuro conferidos. PR #22
  (`7a02b81`) mergeado e publicado no Hosting com confirmação do usuário
  (domínio com o mesmo sha256 da `main`).

### 2026-11-18 — cutover do login em produção (Onda 4b)

- Cópia local fresca (só leitura, REST público ainda liberado pela contenção):
  `fluxo` (tasks, meetings, routine) e 8 clientes, em `backups/`.
- Console (usuário): e-mail/senha ativado; criação e exclusão pelo usuário
  desativadas; proteção contra enumeração ligada; política de senha "exigir"
  com mínimo 10; `crm.somosvra.com.br` já nos domínios autorizados; 4 contas
  criadas (uma corrigida: e-mail digitado errado, excluída e recriada).
- Perfis: UIDs lidos com `auth_get_users`; 4 `fluxo_users/{uid}` criados com
  `firestore_add_document` (Bruno e Júlia `ceo`/`routine`; Vinicius e Luiza
  `staff`/`routine_<personId>`).
- Hosting publicado da `main` `57702c8` (CI verde): domínio entrega o mesmo
  sha256 do repositório e a tela de login. Bruno criou a senha pelo "Esqueci
  minha senha", entrou e viu CEO View e tarefas.
- Regras completas publicadas da `57702c8`. Teste negativo: `fluxo/tasks`,
  `fluxo/meetings`, `fluxo/routine`, `fluxo_clients`, `fluxo_users` e escrita
  anônima → 403. Bruno recarregou, criou tarefa e conferiu clientes: ok.
- Pendente: primeiro acesso dos outros 3 (estavam dormindo; decisão do usuário
  de fechar o banco antes).

### 2026-11-17 (manhã) — merges com o CI de volta e `main` protegida

- Repositório público → CI voltou. Alerta high novo do `npm audit`
  (GHSA-fc5q-39xc-vjpf, picomatch, só tooling, sem versão corrigida): gate
  `scripts/audit-gate.mjs` com exceção até 2026-12-31 (#15).
- Ondas 1 (#13) e 3 (#16, reaplicada sobre a `main` depois do squash do #13;
  #14 fechado) mergeadas com CI verde; E2E 8/8 na `main` final.
- Ruleset "Proteger main" criado via API do GitHub (id 27511710): PR com
  0 aprovações (dono único), checks `Varredura de segredos (gitleaks)` e
  `Check + dependências + regras do Firestore (emulador)` com branch
  atualizada, só squash, bloqueio de force push e exclusão, sem bypass.
- Respostas do usuário: proteger a `main` = sim; exclusivo de CEO = só a tela
  CEO View (sem mudança nas regras) (#17); avatar do celular pergunta antes
  de sair = sim (opção B): RF-08 ampliado, E09 novo (test-first, falhou antes
  da mudança) e `logout(askFirst)`; E2E **9/9** com as regras completas.

### 2026-11-17 (madrugada) — Claude Code como manager das frentes

- Frente B (Onda 2) e C (Onda 4a) com subagentes Sonnet xhigh em worktrees;
  auditoria das regras (`firestore-rules-auditor`) levou a leitura do próprio
  perfil (RF-04 sem ambiguidade) e a testes de negação estritos. PRs #12 e #11
  mergeados com CI verde.
- Onda 1 do Codex integrada (PR #13); revisão independente achou 2
  bloqueantes (mensagem errada na falha do perfil; `permission-denied` em
  gravação deslogava e apagava o trabalho local) — corrigidos e verificados.
- Onda 3 com subagente Sonnet xhigh (PR #14); revisão sem bloqueantes;
  corrigidos XSS armazenado pré-existente (PDF, CEO View) e a migração legada
  com snapshot só do cache.
- Portas padrão dos emuladores ocupadas pela sessão do Codex: verificação
  local em portas alternativas (harness no scratchpad da sessão).
- CI do GitHub parou por cobrança da conta; resolvido com o repositório público.

### 2026-11-17 — Onda 1: front de login, verificado localmente

- Prévia local solicitada pelo usuário após a entrega: servidor em
  `http://localhost:5500/?emulator=1`, Auth 9099 e Firestore 8080 no
  `demo-fluxo`, mantidos ligados para inspeção. Conta sintética de Bruno da
  fixture criada no emulador; login e dashboard conferidos no Chromium.
- Implementação em `public/index.html`: login e recuperação de senha com
  Firebase Auth 10.12.0, validação de perfil ativo, identidade/papel do perfil,
  boot/cache/listeners somente após sessão, saída desktop/mobile com confirmação
  de pendências e limpeza de dados, modais, listeners e callbacks antigos.
  Autosave iniciado/encerrado com a sessão; pessoas dinâmicas e auditoria seguem
  para a Onda 3.
- Emulador só em `localhost?emulator=1`, projeto `demo-fluxo`, app Firebase
  nomeado `fluxo-emulator` para isolar a persistência de sessões de produção.
- Teste entre abas revelou falha real de RF-09 com `getAuth` seguido de
  `setPersistence`: no SDK 10.12.0 o listener permanecia no armazenamento
  anterior. Corrigido com `initializeAuth` e `browserLocalPersistence` desde a
  inicialização; reprodução específica e rodada completa passaram depois.
- Verificações: `npm run check` (sintaxe, versão única 10.12.0, tsc estrito),
  `git diff --check`, 12 seletores da spec §9.1 presentes e nenhuma referência
  à chave exata de identidade antiga ou ao seletor de pessoas.
- Roteiro temporário `node /tmp/fluxo-wave1-verify.cjs`: **11/11 grupos
  aprovados**, 0 falhas em 18,252 s; login CEO local em 244 ms. Cobre cache e
  Firestore antes da sessão, erros de credencial, reset, perfil ausente/inativo,
  CEO/equipe/Luiza, recarga, logout entre abas/mobile, pendências, SDK bloqueado,
  rede interrompida e acesso negado. Só contas sintéticas nos emuladores.
  Evidência local em `/tmp/fluxo-wave1-evidence/results.json` e screenshots.
- Harness ajustado para aguardar o encerramento nas duas abas e escolher o
  botão dentro do viewport no mobile; sem suite da Onda 4a adicionada.
  Revisão independente sem achados bloqueantes. Sem alterações nas regras,
  configurações ou dependências. Commit local autorizado pelo usuário após a
  prévia; sem push, deploy ou escrita em produção.

### 2026-11-16 (fim da noite) — domínio próprio no Firebase Hosting

- Console do Firebase: `crm.somosvra.com.br` adicionado (configuração rápida
  pediu CNAME). No hPanel, o `crm` era um único `ALIAS` para
  `crm.somosvra.com.br.cdn.hstgr.net` (TTL 300): apagado e substituído por
  `CNAME crm → fluxo-app-59174.web.app` (TTL 300). Tropeço: o campo *Nome*
  com `crm.` (ponto final) foi recusado.
- DNS público já resolvia para o Firebase logo depois; certificado em ~16 min;
  propagação na CDN do Firebase em poucos minutos (20/20 acessos válidos).
- No domínio próprio vale o HSTS do `firebase.json` (no `web.app` o Firebase
  impõe o dele). Usuário testou o app no navegador: ok.

### 2026-11-16 (noite) — caminho AISAC até a contenção em produção

- PR #1 (docs + Onda 0): revisão independente pediu correções (hook de
  segredos no Bash, falha fechada, guard do MCP como allowlist, permissões do
  CI, tipos de updatedBy/updatedAt); corrigidas com testes (`tests/hooks`, 41
  casos) e re-revisão "pode mergear".
- security-scan: só `npm audit` disponível; 5 high via `grpc-js` dos testes
  corrigidas com `overrides`; 14 moderate aceitas e registradas.
- gitleaks: falso positivo nas senhas fictícias da fixture; exceção restrita
  (issue #2) aprovada pelo usuário.
- Squash merge na `main` (`56a8538`), CI verde nesse commit, deploy das regras
  de contenção com `--project prod` e teste pós-deploy em produção (só leitura
  e gravações negadas; nada alterado).
- Verificação manual do usuário em produção (app servido em `localhost:5500`):
  sincronização ok, leitura de tarefas/reuniões/clientes ok, criar, concluir e
  apagar tarefa de teste ok com as regras de contenção.

### 2026-11-16 (tarde) — pré-requisitos S1–S4

- Regras de produção confirmadas via MCP: `allow read, write: if true`; sem
  backup, PITR desligado.
- S1: commits `a0051f7` (config do Claude Code) e `df38583` (docs) na branch
  `docs/fase-1-login`.
- S2: cópia local de produção em `backups/2026-11-16T19-33-05-839Z/`
  (`fluxo`: 3 docs; `fluxo_clients`: 8 docs), fora do git, permissão só do
  usuário, lida via REST sem credencial. Regras de contenção escritas,
  validadas pelo MCP e com C01–C11 verdes; os dados reais cabem nelas.
- S3: Onda 0 no commit `46d0151` (branch `chore/onda-0-fundacao`): `npm ci`,
  `npm run check` e `npm run test:rules` verdes.
- S4: spec §9 (seletores `data-testid`, modo emulador, fixture) e
  `tests/fixtures/users.json`.
- Achado: `setInterval(saveState, 30000)` regrava as tarefas a cada 30 s em
  cada aba → RF-16.

### 2026-11-16

- Análise do `index.html`: app de arquivo único com Firestore, sem
  autenticação; identidade escolhida no navegador (`localStorage.fluxo_me`);
  pessoas fixas no código.
- Escritos: spec da Fase 1, ADR-0001, `contracts/openapi.v1.yaml`, plano de
  ondas, `AGENTS.md`, `CLAUDE.md`, agents/skills/hooks em `.claude/`,
  `settings.json`, `.mcp.json` e `.env.example`.
