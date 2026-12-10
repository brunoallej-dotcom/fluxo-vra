# Spec — Tarefas por cliente e prazos do plano de ação

- **Status**: escrita pelo manager em 2026-12-10 com as decisões do usuário
  (§8). Execução pelos workers `wk1`, `wk2` e `wk3`; o manager revisa toda
  entrega.
- **Origem**: pedido do usuário em 2026-12-10, com dois prints (aba Tarefas e
  aba "Reuniões" de um cliente no Health Score):
  1. "Na aba tarefas, as tarefas devem ser segmentadas por clientes."
  2. "Quando geramos o plano de ação, preciso que já jogue as tarefas no prazo
     estabelecido [...] quando 'adicionamos as tarefas', ele adiciona todas as
     tarefas no mesmo dia."
  3. "Apagar as 25 tarefas que estão no fluxo-vra."
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas TK0–TK6.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml) 1.5.0 (`Task.fromPlanText`, opcional).
- **Regras do Firestore**: sem mudança. `fluxo/tasks` continua um documento
  `{ data: "<JSON Task[]>" }` que qualquer membro ativo grava.

## 1. Visão geral

| # | Problema hoje | Depois |
|---|---------------|--------|
| 1 | A aba Tarefas é uma lista única. O cliente só aparece em letra pequena embaixo do título. | A lista vem em **blocos por cliente** (nome e contagem), com o bloco "Sem cliente" no fim, e ganha o filtro **Cliente**. |
| 2 | "Adicionar às tarefas" cria toda tarefa com a data de hoje (`hsNewTask(c, p.text, '')` → `hsToday()`), mesmo com o prazo escrito na ação ("Prazo sugerido: 04/12/2026."). | Cada tarefa entra **no prazo escrito na ação**. Sem data reconhecível ("Semanalmente"), entra no dia em que foi adicionada. |
| 2b | Apagar uma tarefa que veio do plano não a devolve ao plano: a ação continua com `added: true` e "Adicionar às tarefas" responde "Todas as ações já estão nas tarefas". | Uma ação conta como adicionada **só se a tarefa dela existe**. Apagou a tarefa → a ação volta a ficar pendente e pode ser adicionada de novo. |
| 3 | Em produção, `fluxo/tasks` tem 28 tarefas: 27 vieram do plano da reunião da Tuva Plast com o prazo errado, e 1 é do Bruno, sem cliente ("REUNIAO RICARDO BADEN"). | As 27 da Tuva Plast apagadas, com cópia local antes. A do Bruno fica. Depois, quem quiser aperta "Adicionar às tarefas" na reunião e elas voltam com os prazos certos (efeito do item 2b). |

Fora do escopo: tarefas recorrentes de verdade ("Semanalmente" virar uma
tarefa por semana), encurtar o título da tarefa (continua o texto inteiro da
ação, como hoje), blocos por cliente na CEO View e no Dashboard, e mexer nas
regras do Firestore.

## 2. Requisitos

### 2.1 Tarefas por cliente (aba Tarefas)

- **RTK-01** — A lista da aba Tarefas (`#tasksList`) passa a ser feita de
  **blocos**, um por cliente que tenha ao menos uma tarefa visível depois dos
  filtros. Bloco sem tarefa visível não aparece.
- **RTK-02** — Ordem dos blocos: nome do cliente em ordem alfabética
  (`localeCompare(b, 'pt-BR', { sensitivity: 'base' })`); o bloco **"Sem
  cliente"** sempre por último. Tarefa com `clientId` vazio, ou com um
  `clientId` que não existe mais em `clients`, vai para "Sem cliente".
- **RTK-03** — Dentro de cada bloco, a ordem das tarefas é a de hoje
  (pendentes antes, depois prioridade, depois data). As linhas usam o mesmo
  `buildTaskTableRow(t)` de hoje: cronômetro, menu ⋮, concluir e editar
  continuam iguais.
- **RTK-04** — O cabeçalho do bloco mostra o nome do cliente e a quantidade de
  tarefas **visíveis** naquele bloco. Clicar no cabeçalho recolhe ou abre o
  bloco. Quais blocos estão recolhidos fica guardado na memória da página
  enquanto a sessão durar (sobrevive a um novo `renderTasks()`, não ao
  recarregar a página). Começa tudo aberto.
- **RTK-05** — Novo filtro **Cliente** na barra (`.tk-toolbar`), depois de
  "Prioridade": primeira opção "Cliente" (= todos), depois "Sem cliente",
  depois cada cliente de `clients` em ordem alfabética. Combina com busca,
  status, prioridade e responsável (todos precisam bater). As opções são
  refeitas a cada `renderTasks()` (cliente novo aparece sem recarregar); se o
  cliente escolhido sumir, o filtro volta para "Cliente".
- **RTK-06** — Nenhuma tarefa depois dos filtros → o mesmo vazio de hoje
  ("Nenhuma tarefa encontrada"), sem blocos.
- **RTK-07** — Nome do cliente sempre com `escHtml`. Nada muda no formato dos
  dados nem nas gravações.
- **RTK-08** (acrescentado na TK4, 2026-12-10) — Se a aba Tarefas estiver
  aberta, ela é redesenhada quando chegam do banco tarefas ou clientes
  (`tasksRefreshIfVisible()` nos listeners de `fluxo/tasks` e
  `fluxo_clients`). Antes só a Dashboard e o Health Score se atualizavam; quem
  abria a aba logo depois de entrar via a lista vazia ou sem os blocos até
  mexer num filtro (achado pelos E2E TKE01 e TKE04).

### 2.2 Prazos do plano de ação (Health Score → cliente → Reuniões)

- **RTK-10** — Ao adicionar ações do plano às tarefas, por qualquer um dos três
  caminhos — botão "Adicionar às tarefas" da aba Reuniões
  (`hsAddPlanTaskInline(mid, -1)`), bolinha de uma ação
  (`hsPlanCircle` → `hsAddPlanTaskInline(mid, i)`) e, no modal de editar
  reunião, "＋ Tarefa" / "＋ Adicionar todos às tarefas" (`hsAddPlanTask`) —
  a data da tarefa (`date`) é
  `hsPlanDueDate(hsParseAction(p.text).due, dataDaReunião, hsToday())`.
  `dataDaReunião` é `m.date` na aba e o valor de `#hsMtDate` no modal.
- **RTK-11** — `hsPlanDueDate(dueText, refDate, today)` é uma **função pura**
  (só recebe e devolve texto, sem ler a tela nem o estado) que devolve
  `'AAAA-MM-DD'`, pelas regras da §4.1. Prazo que já passou **fica como
  está** (a tarefa aparece atrasada, em vermelho). Prazo sem data
  reconhecível ("Semanalmente", "Diariamente", vazio, data impossível) →
  `today`.
- **RTK-12** — `hsParseAction` aceita qualquer palavra depois de "Prazo":
  "Prazo:", "Prazo sugerido:", "Prazo combinado:", "Prazo final:". Regex:
  `/^prazo(?:\s+[a-zà-ú]+)?:\s*(.+)$/i`. Hoje "Prazo combinado: 03/12/2026"
  cai em `sub` e a ação fica sem prazo.
- **RTK-13** — O responsável da tarefa sai de
  `hsWhoKey(hsParseAction(p.text).who)` também no modal de editar reunião (hoje
  só a aba Reuniões faz isso; o modal deixa sempre quem clicou). Sem nome
  reconhecido → quem clicou, como hoje.
- **RTK-14** — **"Adicionada" passa a ser calculado**: a ação `p` da reunião
  `m` do cliente `c` está adicionada se e só se existe tarefa com
  `t.clientId === c.id && t.fromMeetingId === m.id && (t.fromPlanText === p.text || t.title === p.text)`.
  Vale para: o botão "Adicionar às tarefas" (só aparece se houver ação
  pendente; adiciona só as pendentes), a bolinha (vazia se pendente), a pílula
  "Na tarefa" e o botão "＋ Adicionar todos às tarefas" do modal. O campo
  `added` da ação continua sendo gravado como `true` ao adicionar (dado antigo
  e contrato), mas **não é mais lido** para decidir nada.
- **RTK-15** — Toda tarefa criada a partir do plano ganha
  `fromPlanText: p.text` (contrato 1.5.0). Assim, renomear a tarefa não faz a
  ação parecer pendente nem gera tarefa repetida. Tarefas antigas, sem o
  campo, continuam reconhecidas pelo título.
- **RTK-16** — Nada de tarefa repetida: clicar duas vezes em "Adicionar às
  tarefas" cria cada tarefa uma vez só; na segunda vez aparece o aviso de hoje
  ("Todas as ações já estão nas tarefas").
- **RTK-17** — O prompt de "Copiar prompt" (`hsCopyPrompt`) passa a pedir o
  prazo como data. A linha do formato fica:
  `1. [ação] — Responsável: [nome] — Prazo sugerido: [DD/MM/AAAA; se for algo recorrente, escreva a frequência, como "Semanalmente"]`
  e, antes dela, a frase
  `Os prazos devem ser datas a partir de ${date}, a data da reunião.`
- **RTK-18** — A data mostrada ao lado de cada ação na aba Reuniões continua a
  mesma (o texto do prazo, ou a data da tarefa quando não há texto).

### 2.3 Apagar as 27 tarefas da Tuva Plast (operação em produção)

- **RTK-20** — Apagar de `fluxo/tasks` exatamente as tarefas com
  `clientId === 1791228944651826` (Tuva Plast) **e**
  `fromMeetingId === 1796917430740349` (a reunião de 2026-12-10). Conferido
  em 2026-12-10: 27 tarefas (ids 2 a 28; 26 abertas, 1 concluída). Fica só a
  tarefa id 1 ("REUNIAO RICARDO BADEN", Bruno, sem cliente).
- **RTK-21** — Antes de gravar: cópia do documento inteiro em
  `backups/fluxo-tasks-<data-hora>.json` (pasta fora do git). Se a contagem
  não for 27 apagadas e 1 mantida, **parar** e voltar ao usuário (alguém
  mexeu nas tarefas no meio).
- **RTK-22** — O documento da Tuva Plast (`fluxo_clients/1791228944651826`)
  **não é alterado**. Com o RTK-14 no ar, as 27 ações voltam a aparecer como
  pendentes sozinhas.
- **RTK-23** — Gravação pelo MCP do Firebase (credencial de dono, passa por
  cima das regras), com confirmação do usuário no `firebase-mcp-guard`. O
  documento novo mantém o formato do app: `data` (JSON das tarefas que ficam),
  `updatedBy` (uid do Bruno, lido de `fluxo_users`) e `updatedAt` (agora).
- **RTK-24** — Depois de gravar: ler de novo o documento e conferir 1 tarefa;
  2 minutos depois, ler outra vez (o app aberto de alguém recebe a lista nova
  pelo listener; só regravaria a lista velha se a pessoa tivesse uma alteração
  local ainda não salva).

### 2.4 Não funcionais

- **RTK-30** — Edição mínima no `public/index.html`; estilo do arquivo
  (funções globais, `escHtml`). Datas sempre locais, montadas com `getFullYear`,
  `getMonth` e `getDate` (nunca `toISOString`, que muda o dia à noite no
  Brasil).
- **RTK-31** — Nenhuma dependência nova.
- **RTK-32** — Editar o `index.html` só pela ferramenta de arquivo
  (`apply_patch` no Codex, Edit no Claude Code), nunca por python, sed ou
  heredoc: o `secrets-guard` recusa comandos com palavras terminadas em
  `.key` (falso positivo conhecido).

## 3. Design técnico

### 3.1 Pontos de mudança no `public/index.html`

| Onde (procure com `grep -n`) | Mudança | Requisitos |
|---|---|---|
| `<select class="sel" id="tkPrio"` | Depois dele, `<select class="sel" id="tkClient" data-testid="tk-client-filter" onchange="setTaskFilter('client',this.value)">` (opções montadas pelo JS) | RTK-05 |
| `const tasksFilter = {` | Ganha `client:'all'`; nova `const tkCollapsed = new Set();` | RTK-04, RTK-05 |
| `function renderTasks()` | Filtro por cliente; montar os blocos (§3.2); preencher `#tkClient` | RTK-01–RTK-06 |
| CSS, perto de `.tk-row.tk-head` | Estilo do cabeçalho do bloco (§3.2), claro e escuro, com as variáveis de cor existentes | RTK-04 |
| `function hsParseAction` | Regex do prazo (RTK-12) | RTK-12 |
| Nova `function hsPlanDueDate` perto de `hsParseAction` | §4.1 | RTK-11 |
| `function hsPlanTask` | Casa por `fromPlanText` ou título (RTK-14) | RTK-14, RTK-15 |
| `function hsMeetingsTab` | `pending` e bolinha pelo `hsPlanTask`, não pelo `p.added` | RTK-14 |
| `function hsAddPlanTaskInline` | Pendentes = sem tarefa; `date` pelo `hsPlanDueDate`; `fromPlanText` | RTK-10, RTK-14–RTK-16 |
| `function hsAddPlanTask` e `function hsRenderPlan` (modal) | Idem, com `#hsMtDate`, responsável (RTK-13) e pílula "Na tarefa" calculada | RTK-10, RTK-13–RTK-16 |
| `function hsCopyPrompt` | Texto do prompt (RTK-17) | RTK-17 |

### 3.2 Marcação dos blocos (seletores congelados para o E2E)

```html
<div class="tk-group" data-testid="tk-group" data-client-id="<Client.id | none>">
  <button type="button" class="tk-group-head" data-testid="tk-group-head"
          aria-expanded="true" onclick="toggleTaskGroup('<Client.id | none>')">
    <span class="tk-group-name">Tuva Plast</span>
    <span class="tk-group-count" data-testid="tk-group-count">26</span>
  </button>
  <div class="tk-group-rows"><!-- buildTaskTableRow(t) de cada tarefa --></div>
</div>
```

- Recolhido: `aria-expanded="false"` e `.tk-group-rows` com `hidden`.
- `toggleTaskGroup(key)` põe ou tira `key` do `tkCollapsed` e chama
  `renderTasks()`.
- `data-client-id` é `String(Client.id)` ou `none`; o `value` das opções do
  `#tkClient` usa os mesmos valores (`all` para "Cliente").
- O cabeçalho da tabela (`.tk-row.tk-head`) continua no topo, fora dos blocos.

### 3.3 Threat model rápido

- **Entrada não confiável**: o texto do plano vem de uma IA, colado por
  alguém da equipe. Continua passando por `escHtml` ao montar HTML. As regex
  da §4.1 são simples (sem repetição aninhada), sem risco de travar o
  navegador com texto longo.
- **Integridade**: o item 3 grava em produção com credencial de dono. Mitigado
  por cópia antes, filtro por dois ids, conferência da contagem antes e depois
  e confirmação do usuário (RTK-21–RTK-24).
- **Autorização**: nada muda. Qualquer membro ativo já grava `fluxo/tasks`.

## 4. Modelo de dados

### 4.1 `hsPlanDueDate(dueText, refDate, today)`

Entradas: `dueText` (texto do prazo, pode ser vazio), `refDate` (data da
reunião `'AAAA-MM-DD'`; se vazia ou inválida, usa `today`), `today`
(`'AAAA-MM-DD'`). Saída: `'AAAA-MM-DD'`.

O texto é normalizado (minúsculas, sem acento) e as regras são tentadas nesta
ordem; vale a primeira que der uma **data real do calendário** (31/02 não vale
e passa para a próxima regra):

1. **Data numérica**: primeira ocorrência de `dd/mm/aaaa`, `dd/mm/aa` ou
   `dd/mm` (separador `/`, `-` ou `.`). Ano de 2 dígitos = 2000 + aa.
2. **Data por extenso**: `dd de <mês>` ou `dd de <mês> de aaaa` (meses de
   janeiro a dezembro, sem acento: "marco").
3. **Sem ano** (nas regras 1 e 2): usa o ano da `refDate`; se a data ficar
   mais de 31 dias antes da `refDate`, usa o ano seguinte (reunião em 20/12,
   prazo "05/01" → janeiro do ano seguinte).
4. **Palavras relativas à data da reunião**: "depois de amanha" (+2),
   "amanha" (+1), "hoje" (+0), "proxima semana" (+7), "em N dias" ou
   "N dias" (+N), "em N semanas" ou "N semanas" (+7N).
5. **Dia da semana** ("segunda", "terca", "quarta", "quinta", "sexta",
   "sabado", "domingo", com ou sem "-feira" e "proxima"): a próxima vez
   **depois** da data da reunião (reunião numa quinta + "quinta" = a quinta
   seguinte).
6. Nada reconheceu → `today`.

Casos de referência (viram teste na TKE05):

| `dueText` | `refDate` | `today` | Resultado |
|---|---|---|---|
| `04/12/2026.` | 2026-12-10 | 2026-12-10 | 2026-12-04 |
| `11/12/2026, condicionado ao recebimento dos materiais.` | 2026-12-10 | 2026-12-10 | 2026-12-11 |
| `03/12/2026, até às 18h.` | 2026-12-10 | 2026-12-10 | 2026-12-03 |
| `04/12/26` | 2026-12-10 | 2026-12-10 | 2026-12-04 |
| `15/12` | 2026-12-10 | 2026-12-10 | 2026-12-15 |
| `5/1` | 2026-12-20 | 2026-12-20 | 2027-01-05 |
| `10 de janeiro de 2027` | 2026-12-10 | 2026-12-10 | 2027-01-10 |
| `20 de dezembro` | 2026-12-10 | 2026-12-10 | 2026-12-20 |
| `Hoje` | 2026-12-10 | 2026-12-12 | 2026-12-10 |
| `amanhã` | 2026-12-10 | 2026-12-12 | 2026-12-11 |
| `depois de amanhã` | 2026-12-10 | 2026-12-12 | 2026-12-12 |
| `em 3 dias` | 2026-12-10 | 2026-12-10 | 2026-12-13 |
| `2 semanas` | 2026-12-10 | 2026-12-10 | 2026-12-24 |
| `próxima semana` | 2026-12-10 | 2026-12-10 | 2026-12-17 |
| `sexta-feira` | 2026-12-10 | 2026-12-10 | 2026-12-11 |
| `segunda` | 2026-12-10 | 2026-12-10 | 2026-12-14 |
| `quinta` | 2026-12-10 | 2026-12-10 | 2026-12-17 |
| `Semanalmente.` | 2026-12-10 | 2026-12-12 | 2026-12-12 |
| `Diariamente.` | 2026-12-10 | 2026-12-12 | 2026-12-12 |
| `` (vazio) | 2026-12-10 | 2026-12-12 | 2026-12-12 |
| `31/02/2026` | 2026-12-10 | 2026-12-12 | 2026-12-12 |
| `15/12` | `` (vazia) | 2026-12-12 | 2026-12-15 |

(2026-12-10 é uma quinta-feira.)

### 4.2 `Task.fromPlanText` (contrato 1.5.0)

Texto, opcional: o `text` da ação do plano que originou a tarefa. Gravado só
quando a tarefa nasce do plano. Mudança só de acréscimo: versões antigas do
app ignoram o campo e preservam o objeto ao regravar a lista (`tasks` é
gravado inteiro).

## 5. Contratos

- `contracts/openapi.v1.yaml`: versão 1.5.0, `Task.fromPlanText`.
- `firestore.rules`: sem mudança (o conteúdo de `fluxo/tasks` é um texto JSON
  que as regras não leem).

## 6. Edge cases

| Caso | Comportamento |
|---|---|
| Cliente renomeado | O bloco usa o nome atual (`hsGet(t.clientId).name`). |
| Cliente apagado do Health Score com tarefas | As tarefas vão para "Sem cliente" (RTK-02). |
| Dois clientes com o mesmo nome | Dois blocos, separados pelo `data-client-id`. |
| Filtro "Cliente" num cliente sem tarefas | Lista vazia com "Nenhuma tarefa encontrada". |
| Ação repetida no plano (mesmo texto duas vezes) | O `hsParsePlan` já não deixa entrar texto repetido. |
| Tarefa do plano renomeada | Continua contando como adicionada pelo `fromPlanText` (RTK-15). |
| Tarefa antiga do plano renomeada (sem `fromPlanText`) | A ação volta a parecer pendente; adicionar de novo cria outra tarefa. Aceito: só afeta tarefas criadas antes da TK2. |
| Reunião sem data | Datas relativas contam a partir de hoje (`refDate` vazia → `today`). |
| Prazo "03/12/2026, até às 18h." | Data 2026-12-03; o horário não é preenchido (fica no título). |
| Alguém com alteração não salva enquanto o item 3 grava | Pode regravar a lista velha; a leitura 2 minutos depois (RTK-24) pega isso, e o manager repete com nova cópia. |

## 7. Plano de testes

Sem teste de regras novo (regras não mudam). E2E novos em
`tests/e2e/tasks.spec.ts`, contra os emuladores, com helper em
`tests/e2e/support/tasks.ts` (semear `fluxo/tasks` e um cliente com reunião e
plano; ler `fluxo/tasks`). Data do navegador fixa em 2026-12-10 12:00
(`page.clock.setFixedTime`), fuso `America/Sao_Paulo`.

| Id | O que prova |
|---|---|
| TKE01 | Tarefas de dois clientes ("Beta" e "Alfa") e uma sem cliente → blocos na ordem Alfa, Beta, Sem cliente, com as contagens certas; tarefa com `clientId` de cliente inexistente cai em "Sem cliente" (RTK-01–RTK-03) |
| TKE02 | Filtro Cliente: "Alfa" → só o bloco Alfa; "Sem cliente" → só esse bloco; volta para "Cliente" → todos (RTK-05) |
| TKE03 | Filtros combinados: Cliente + Responsável + busca; bloco sem tarefa visível some; nada visível → "Nenhuma tarefa encontrada" (RTK-01, RTK-05, RTK-06) |
| TKE04 | Clicar no cabeçalho recolhe (`aria-expanded="false"`, linhas escondidas) e abre de novo; continua recolhido depois de concluir uma tarefa de outro bloco (RTK-04) |
| TKE05 | `hsPlanDueDate` com todos os casos da tabela da §4.1, via `page.evaluate` (RTK-11) |
| TKE06 | Reunião com 4 ações (data passada, data futura, "Semanalmente.", "Prazo combinado: 15/12/2026") → "Adicionar às tarefas" → no banco, cada tarefa com a data certa, `fromPlanText`, responsável reconhecido e `fromMeetingId` (RTK-10–RTK-12, RTK-15) |
| TKE07 | Clicar de novo em "Adicionar às tarefas" (ou na bolinha de uma ação já adicionada) não cria tarefa repetida (RTK-16) |
| TKE08 | Apagar uma tarefa que veio do plano → a ação volta a ficar pendente (bolinha vazia, botão "Adicionar às tarefas" visível) → adicionar de novo cria uma tarefa só, com a mesma data (RTK-14) |
| TKE09 | Renomear uma tarefa do plano → a ação continua adicionada (RTK-15) |
| TKE10 | Modal de editar reunião: "＋ Tarefa" de uma ação → data pelo prazo e responsável reconhecido; pílula "Na tarefa" (RTK-10, RTK-13, RTK-14) |

Antes do merge: `npm run check`, `npm run test:rules` (não pode quebrar) e
`npm run test:e2e` inteiro. Prints da aba Tarefas em blocos (claro e escuro) e
da reunião depois de "Adicionar às tarefas".

Manual depois de publicar: abrir a aba Tarefas e a reunião da Tuva Plast em
`crm.somosvra.com.br`.

## 8. Decisões do usuário (2026-12-10)

| Pergunta | Decisão |
|---|---|
| Quais tarefas apagar (havia 28, não 25)? | As 27 da reunião da Tuva Plast; manter "REUNIAO RICARDO BADEN". |
| Como separar por cliente? | Blocos por cliente com contagem, "Sem cliente" no fim, e filtro "Cliente". |
| Prazo sem data ("Semanalmente")? | No dia em que a tarefa é adicionada. |
| Prazo que já passou? | Manter a data sugerida (aparece atrasada). |

Padrões adotados pelo manager (o usuário pode mudar): datas relativas contam a
partir da data da reunião; blocos recolhidos só na memória da sessão; título
da tarefa continua o texto inteiro da ação.

## 9. Interfaces congeladas

- `hsPlanDueDate(dueText, refDate, today) → 'AAAA-MM-DD'` (global).
- `toggleTaskGroup(key)` (global); `tasksFilter.client` (`'all' | 'none' | String(Client.id)`).
- Seletores: `tk-client-filter` (`#tkClient`), `tk-group` (`data-client-id`),
  `tk-group-head` (`aria-expanded`), `tk-group-count`.
- `Task.fromPlanText` (texto, opcional).
