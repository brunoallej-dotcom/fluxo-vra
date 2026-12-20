# Spec — Plano de ação integrado ao Fluxo

- **Status**: escrita pelo manager e **aprovada pelo usuário em 2026-12-20**,
  com as decisões da §8.
- **Origem**: pedido do usuário em 2026-12-20. Na aba Health Score → cliente →
  Reuniões, a pessoa cola a transcrição (hoje sempre as anotações do Gemini),
  copia um prompt, leva a uma IA e cola o plano de volta. O usuário quer manter
  esse caminho (sem IA paga dentro do Fluxo), com um prompt melhor, e que o
  plano **converse com o resto do Fluxo**.
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas PA0–PA10.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml) 1.10.0 (`Task.waitingClient`, opcional, aditivo).
- **Regras do Firestore**: sem mudança.
- **Spec anterior**: [`tarefas-por-cliente-e-prazos.md`](tarefas-por-cliente-e-prazos.md).
  Esta spec **substitui** o RTK-13 (sem nome → quem clicou), o RTK-17 (texto do
  prompt) e, só na tela, a parte do RTK-11 que põe prazo sem data em "hoje".

> O repositório é público. Spec, testes e fixtures usam só clientes e conversas
> inventados. Nenhuma transcrição real entra no repositório.

## 1. Visão geral

| # | Hoje | Depois |
|---|------|--------|
| 1 | O prompt pede ação, responsável e prazo. A IA tende a copiar as "Próximas etapas" do Gemini. | Prompt novo, aprovado pelo usuário, que confere os detalhes, junta repetições, cobre riscos e diz quando cada ação está pronta. |
| 2 | A data do campo vale mais que a da transcrição: reunião do dia 18 registrada no dia 20 gera prazos contados do dia 20. | O Fluxo lê a data no começo das anotações do Gemini e oferece corrigir. |
| 3 | "Adicionar às tarefas" cria tudo direto. Responsável não reconhecido vira quem clicou; prazo sem data vira hoje; a linha inteira vira o título. | **Tela de conferência**: cada ação com título curto, quem faz, até quando e "depende do cliente". Nada é criado com campo em branco. |
| 4 | Depois de criadas, as tarefas somem no meio das outras. | O andamento do plano aparece no cliente, na carteira, na reunião seguinte e na CEO View. |
| 5 | A reunião com o cliente não aparece na agenda. | Aparece na Agenda Mensal e no calendário do Dashboard. |

**Duas entregas**, cada uma publicada e usada antes da seguinte:

- **Entrega 1** — do registro à tarefa certa (§2.1 a §2.3).
- **Entrega 2** — o plano aparece no resto do Fluxo (§2.4 e §2.5).

**Fora do escopo**: gerar o plano por IA dentro do Fluxo; tarefas recorrentes;
avisar por WhatsApp; mostrar reunião de cliente na Agenda Semanal (ela só
mostra tarefas); guardar a transcrição fora da ficha do cliente (§6, "Ficha
grande").

## 2. Requisitos

### 2.1 Prompt e leitura da resposta (Entrega 1)

- **RPA-01** — "Copiar prompt" (modal e aba) copia o texto da §4.1, com
  cliente, segmento, data da reunião e equipe preenchidos. A equipe são os
  nomes de `activePeople()`, não uma lista fixa.
- **RPA-02** — Se o cliente tem "Anotações importantes", elas entram no bloco
  opcional da §4.1 (já entram no prompt atual). Sem anotações, sem bloco.
- **RPA-03** — No modal, ao lado de "Copiar prompt": links **Claude**,
  **ChatGPT** e **Gemini** (`https://claude.ai/new`, `https://chatgpt.com/`,
  `https://gemini.google.com/app`), em nova aba, `rel="noopener"`. O link não
  leva nenhum dado. Aviso depois de copiar: "Prompt copiado — cole na IA que
  preferir".
- **RPA-04** — **Data da transcrição**: `hsTranscriptDate(text)` lê as 10
  primeiras linhas (300 caracteres de cada) e reconhece `dez. 18, 2026`, `18 de
  dez. de 2026`, `18 de dezembro de 2026`, `18/12/2026`, `2026/12/18`,
  `2026-12-18` e `Dec 18, 2026`. Se a data achada é diferente do campo Data,
  aparece logo abaixo da transcrição: "A transcrição diz 18/12/2026" com o
  botão **Usar esta data**. O campo nunca muda sozinho. O aviso some quando as
  datas ficam iguais.
- **RPA-05** — **Resposta da IA** (`hsPlanLines(raw)`): uma ação por linha. É
  ação a linha numerada, com marcador, ou **sem nenhum dos dois mas com
  `Responsável:` nela** (copiar a lista de um chat costuma perder os números).
  Ignora linha vazia, título, cerca de código e linha terminada em `:`. Linha
  que começa com um rótulo conhecido (`Responsável:`, `Prazo:`, `Pronto
  quando:`), **com ou sem marcador antes**, é **continuação** da ação anterior.
  Título e item numerado terminado em `:` encerram a ação anterior (o rótulo
  que vier depois não é dela); frase solta no meio da ação não encerra.
  Texto repetido não entra de novo. Vale para resposta em negrito (`**`).
- **RPA-06** — Resposta `CLIENTE TROCADO` (sem diferença de maiúsculas, com ou
  sem pontuação, aspas ou negrito) não cria ação. Aviso: "A IA achou que esta
  transcrição não é de <cliente>. Confira o cliente e a transcrição."
- **RPA-07** — Limites: até 40 ações por vez e 1.000 caracteres por ação. O
  que passar fica de fora, com aviso de quantas ficaram.

### 2.2 Tela de conferência (Entrega 1)

- **RPA-10** — Todo caminho que cria tarefa do plano abre a **conferência**
  (`#hsReviewModal`): "Processar plano" (com as ações novas), "＋ Tarefa" e
  "＋ Adicionar todos às tarefas" no modal; "Adicionar às tarefas" e a bolinha
  vazia na aba. Só entram ações que ainda não têm tarefa (RTK-14 continua).
- **RPA-11** — O topo mostra o que evita erro de cliente e data: **nome do
  cliente** e data da reunião ("8 ações da reunião de 18 dez 2026").
- **RPA-12** — Cada ação mostra:
  - caixa **incluir** (marcada);
  - **Ação**: o título curto, editável;
  - **Quem faz**: pessoas ativas. Sem nome reconhecido, fica em "Escolha…";
  - **Até quando**: a data do prazo. Sem data reconhecida, fica em branco;
  - **Depende do cliente**: marcada quando o responsável começa com "Cliente";
  - só leitura, quando houver: "Pronto quando: …", o texto original do
    responsável não reconhecido ("A IA escreveu: …"), "prazo sugerido pela IA"
    e "prazo já passou".
- **RPA-13** — `Cliente (cobrar: Julia)` → quem faz = Julia e "Depende do
  cliente" marcado.
- **RPA-14** — **Criar N tarefas** só funciona se toda ação incluída tem
  título, pessoa e data. Se falta algo, os campos ficam destacados, o foco vai
  ao primeiro e a mensagem diz quantas ações faltam. Nada é criado pela metade.
- **RPA-15** — Ação desmarcada **não é apagada**: fica no plano, sem tarefa, e
  pode ser adicionada depois.
- **RPA-16** — Ao criar: grava a reunião (se veio do modal) e as tarefas numa
  tacada só, fecha os modais, mostra a aba Reuniões naquela reunião e avisa
  "N tarefas criadas". Cancelar volta para onde estava, sem gravar nada; `Esc`
  pergunta antes se algum campo foi alterado. Reunião e tarefas vão num lote
  único do Firestore: ou entra tudo, ou nada. Se o banco recusar, avisa "As
  tarefas não foram salvas. Confira a conexão e tente de novo."
- **RPA-17** — Antes de gravar: exige tarefas e clientes já carregados do banco
  (senão a gravação apagaria as dos outros), busca o cliente atual por id e
  pula ação que outra pessoa já adicionou no meio tempo. Dois cliques não
  duplicam.

### 2.3 A tarefa que nasce do plano (Entrega 1)

- **RPA-20** — Campos: `title` = título conferido; `desc` = "Pronto quando: …"
  e o que mais houver na linha; `date`; `owner`; `clientId`; `fromMeetingId`;
  `fromPlanText` = texto inteiro da ação (o que liga a tarefa ao plano);
  categoria "Sucesso do Cliente"; prioridade média, como hoje.
- **RPA-21** — `waitingClient: true` quando "Depende do cliente" está marcado;
  ausente nos outros casos. A tarefa é **da pessoa que cobra**; concluir a
  tarefa quer dizer que o cliente entregou.
- **RPA-22** — Tarefa pendente com `waitingClient` mostra o selo **"Aguardando
  cliente"** na aba Tarefas, na aba Tarefas do cliente e no Dashboard.
- **RPA-23** — No modal de tarefa, a caixa "Depende do cliente" permite corrigir.
  Só aparece com um cliente escolhido; tirar o cliente apaga o campo.
- **RPA-24** — Tarefas e planos antigos continuam funcionando como estão, sem
  migração. O título das tarefas já criadas não muda.

### 2.4 Andamento do plano no Fluxo (Entrega 2)

"Combinado" = tarefa com `clientId` e `fromMeetingId`. "Atrasado" = combinado
pendente com data antes de hoje.

- **RPA-30** — **Na reunião** (aba Reuniões): barra de andamento do plano — "3
  de 8 feitas · 1 atrasada · 2 aguardando cliente · 1 sem tarefa". Só as partes
  diferentes de zero aparecem.
- **RPA-31** — **Reuniões anteriores**: se o cliente tem combinados pendentes de
  outras reuniões (de data igual ou anterior), a aba mostra no topo "Ficou da
  última vez" com a lista (título, pessoa, data, selos) e o botão de concluir.
  A mesma lista, só para leitura, aparece ao abrir "Nova reunião".
- **RPA-32** — **No prompt**: essas pendências entram no bloco opcional da
  §4.1, para a IA não repetir o que já é tarefa.
- **RPA-33** — **Na carteira** (cartões do Health Score): linha "Combinados: 5
  abertos · 1 atrasado". Sem combinado aberto, sem linha. O cálculo da nota
  **não muda**.
- **RPA-34** — **Na CEO View**: bloco "Combinados com clientes", da empresa
  toda, com os clientes que têm combinado atrasado ou aguardando cliente: nome,
  atrasados, aguardando. Mais atrasados primeiro, até 8, com "e mais N". Clicar
  abre o cliente na aba Reuniões. Vazio: "Nenhum combinado atrasado".
- **RPA-35** — Os números saem das tarefas na hora de desenhar. Nada novo é
  gravado, então nunca ficam desatualizados. O bloco da CEO View se refaz quando
  chegam tarefas ou clientes do banco.

### 2.5 Reunião do cliente na agenda (Entrega 2)

- **RPA-40** — A Agenda Mensal (células e painel do dia) e o calendário do
  Dashboard mostram as reuniões dos clientes: "<cliente> — <título>", horário e
  rótulo "Reunião com cliente". Clicar no painel abre o cliente nessa reunião.
- **RPA-41** — Só leitura, calculado a partir da ficha do cliente. Nada é
  copiado para `fluxo/meetings`, então não há reunião repetida nem cópia velha.
  Alterar ou excluir na ficha muda a agenda.

### 2.6 Não funcionais

- **RPA-50** — Edição mínima no `public/index.html`, no estilo do arquivo.
  Todo texto do plano, da transcrição e do cliente passa por `escHtml` (ou
  `value`/`textContent`). Links por `hsSafeUrl` ou fixos.
- **RPA-51** — Nenhuma dependência nova. Datas locais, nunca `toISOString`.
- **RPA-52** — Funciona no celular (largura de 360 px, sem rolagem lateral), no
  tema claro e no escuro, e só com o teclado.
- **RPA-53** — Nada da transcrição ou do plano em `console.*`.

## 3. Design técnico

### 3.1 Pontos de mudança no `public/index.html`

| Onde (`grep -n`) | Mudança | Requisitos |
|---|---|---|
| `function hsCopyPrompt` | Usa a nova `hsBuildPlanPrompt` | RPA-01, 02, 32 |
| `function hsParseAction` | Rótulos, `client`, `suggested`, `doneWhen` (§4.2) | RPA-12, 13 |
| `function hsParsePlan` | Usa a nova `hsPlanLines`; abre a conferência | RPA-05–07, 10 |
| `id="hsMeetingModal"` | Três links de IA; aviso de data | RPA-03, 04 |
| Novo `id="hsReviewModal"`, depois do `hsMeetingModal` | Tela de conferência | RPA-10–17 |
| `hsAddPlanTask`, `hsAddPlanTaskInline`, `hsPlanCircle` | Abrem a conferência | RPA-10 |
| `function hsCreatePlanTasks` | Recebe as linhas conferidas, não o plano cru | RPA-16, 17, 20, 21 |
| `id="taskModal"`, `saveTask`, `editTask` | Caixa "Depende do cliente" | RPA-23 |
| `buildTaskTableRow`, `buildDashTaskRow`, aba `tarefas` do `hsTabHtml` | Selo | RPA-22 |
| `function hsMeetingsTab`, `hsRenderGrid` | Andamento, pendências, linha da carteira | RPA-30, 31, 33 |
| `function renderCEOContent`, perto de `ceoFunnelHtml` | Bloco e `ceoRefreshPlans` | RPA-34, 35 |
| `function dayEvents`, `renderMonth`, `renderMonthPanel`, `renderMiniCal`; listener de `fluxo_clients` | Reuniões dos clientes | RPA-40, 41 |

### 3.2 Threat model rápido

- **Texto não confiável**: transcrição e resposta da IA podem conter HTML ou
  instruções. No Fluxo são só texto (RPA-50), e nada vira tarefa sem uma pessoa
  conferir (RPA-14). A conferência é também a barreira contra erro ou instrução
  plantada na transcrição.
- **Travamento**: expressões regulares sem repetição aninhada e entrada limitada
  (RPA-07); a data só olha as 10 primeiras linhas.
- **Dados pessoais**: a transcrição vai para a IA que a pessoa escolher, como já
  acontece hoje. O Fluxo não envia nada sozinho e os links não levam dados.
  Recomendação à equipe: usar conta da empresa com treino desligado.
- **Perda de dados**: `fluxo/tasks` é gravado inteiro; por isso o RPA-17.
- **Autorização**: nada muda. Qualquer membro ativo já lê clientes e grava
  tarefas. A CEO View continua só para CEO.

## 4. Formatos

### 4.1 Prompt (`hsBuildPlanPrompt`)

Texto aprovado pelo usuário em 2026-12-20. `{…}` é preenchido pelo Fluxo.
Blocos com ◆ só aparecem quando há conteúdo, e o ◆ não faz parte do texto.

```text
Você é o gestor de Customer Success de uma agência de marketing e automação. Sua tarefa é transformar o registro de uma reunião em um plano de ação que a equipe consiga executar sem reler a reunião.

CLIENTE: {nome} ({segmento})
DATA DA REUNIÃO: {DD/MM/AAAA}
NOSSA EQUIPE: {nomes}. Quem não está nessa lista é do cliente ou de fora.

◆ O QUE JÁ SABEMOS DO CLIENTE
{anotações importantes}

◆ O QUE JÁ É TAREFA (não repita; só inclua se algo mudou nesta reunião)
- {título} (responsável {nome}, prazo {DD/MM/AAAA})

COMO LER O REGISTRO
O registro são anotações automáticas do Gemini, com Resumo, Decisões, Próximas etapas e Detalhes.
- "Próximas etapas" é só um rascunho. Confira cada item com os "Detalhes" e procure o que ficou de fora: promessas, pedidos, preocupações e datas citadas na conversa.
- "[All]" e "[Unassigned]" não são responsáveis. Indique uma pessoa.
- As anotações podem errar nomes e valores. Se algo se contradiz, crie uma ação para confirmar.
- Ignore conversa informal e a pesquisa de satisfação do final.

COMO MONTAR O PLANO
- Junte ações repetidas ou pequenas que têm o mesmo dono e o mesmo objetivo. Busque entre 8 e 15 ações.
- Cada ação tem um só responsável. Para ação do cliente, escreva: Cliente (cobrar: NOME DA NOSSA EQUIPE).
- Inclua ações para os riscos: desânimo ou insatisfação, pagamento, contrato, falta de tempo, atrasos.
- Cada decisão em aberto vira uma ação para fechar a decisão.
- Prazo sempre em DD/MM/AAAA, contado da data da reunião. Se não foi falado, sugira um realista e escreva (sugerido).
- Ordene por prazo e, no mesmo dia, primeiro o que destrava as outras ações.
- Não invente fatos, valores nem combinados.

RESPOSTA
Se o registro não for desse cliente, responda apenas: CLIENTE TROCADO.
Caso contrário, responda SOMENTE com a lista numerada, sem título, introdução ou comentário. Uma ação por linha, curta, começando com um verbo, neste formato:
1. [ação] — Responsável: [nome] — Prazo: [DD/MM/AAAA] — Pronto quando: [resultado que dá para conferir]
Não use o travessão (—) dentro dos textos, só para separar os campos.

REGISTRO DA REUNIÃO
"""
{transcrição}
"""
```

Sem segmento, a linha fica `CLIENTE: {nome}`. O bloco "O QUE JÁ É TAREFA" entra
na Entrega 2 (RPA-32).

### 4.2 `hsParseAction(text)`

Devolve `{ title, who, due, doneWhen, sub, client, suggested }`.

- Separador: ` — `, ` – ` ou ` - ` quando seguido de um rótulo conhecido; nos
  outros casos, só ` — ` e ` – ` (um hífen no meio da frase não corta o título).
- Rótulos, sem diferença de maiúsculas e acento: `Responsável:`, `Prazo:` (e
  "Prazo <palavra>:", RTK-12), `Pronto quando:`. O resto vai para `sub`.
- `client`: `who` começa com a palavra "Cliente". `suggested`: `due` contém
  "(sugerido)".
- O ponto final de cada campo é retirado.

| Linha | Resultado |
|---|---|
| `Enviar relatório — Responsável: Julia — Prazo: 22/12/2026 (sugerido) — Pronto quando: relatório no grupo` | título "Enviar relatório"; Julia; 22/12/2026; sugerido; pronto quando "relatório no grupo" |
| `Enviar fotos da loja — Responsável: Cliente (cobrar: Bruno) — Prazo: 21/12/2026` | título "Enviar fotos da loja"; Bruno; depende do cliente |
| `Definir o nome do perfil — Responsável: A definir — Prazo: A definir` | pessoa e data em branco |
| `Ajustar pós-venda - Responsável: Luiza - Prazo: 23/12/2026` | título "Ajustar pós-venda"; Luiza; 23/12/2026 |
| `Revisar campanha — Responsável: Bruno — Prazo sugerido: 18/12/2026.` (plano antigo) | título "Revisar campanha"; Bruno; 18/12/2026 |

A data usa a `hsPlanDueDate(due, dataDaReunião, '')` existente: com o último
argumento vazio, prazo não reconhecido volta vazio, e os 22 casos da TKE05 não
mudam.

### 4.3 `Task.waitingClient` (contrato 1.10.0)

Booleano, opcional. Gravado só como `true`. Versões antigas do app ignoram o
campo e o preservam ao regravar a lista.

## 5. Contratos

- `contracts/openapi.v1.yaml`: 1.10.0, `Task.waitingClient`.
- `firestore.rules`: sem mudança; publicação é só do Hosting.

## 6. Edge cases

| Caso | Comportamento |
|---|---|
| A IA responde em tabela ou texto corrido | Nenhuma ação reconhecida: "Nenhuma ação encontrada. Peça à IA a lista numerada." O texto colado fica no campo. |
| A IA cita alguém de fora ("Dr. Fulano") sem escrever "Cliente" | Pessoa em branco, com "A IA escreveu: Dr. Fulano". A pessoa decide. |
| Duas pessoas da equipe na mesma ação | Vale a primeira citada (`hsWhoKey`); dá para trocar. |
| Prazo já passou (plano feito dias depois) | Mantém a data, com o aviso "prazo já passou". |
| Transcrição sem data no começo | Nenhum aviso. |
| Reunião excluída | As tarefas ficam. A confirmação diz quantas tarefas pendentes continuam. Elas contam como combinados e aparecem em "Ficou da última vez". |
| Cliente excluído com a conferência aberta | "Este cliente não existe mais"; nada é gravado. |
| Sair da conta com a conferência aberta | Fecha sem gravar (mesmo mecanismo dos outros modais). |
| Pessoa desativada com tarefa do plano | A tarefa continua dela, como hoje; não aparece em "Quem faz". |
| Ficha grande | A ficha do cliente tem limite de 900.000 caracteres. As anotações do Gemini têm perto de 10 mil por reunião, o que dá mais de 80 reuniões por cliente. Só a transcrição palavra por palavra encheria antes. Reavaliar se isso mudar. |

## 7. Plano de testes

E2E novos em `tests/e2e/plano.spec.ts`, contra os emuladores, com dados
inventados, data fixa em 2026-12-20 12:00 e fuso `America/Sao_Paulo`.

**Entrega 1**

| Id | O que prova |
|---|---|
| PAE01 | O prompt copiado é igual ao da §4.1 com cliente, data, equipe ativa e transcrição; com e sem segmento e anotações; pessoa inativa não entra; os três links abrem em nova aba, sem dados (RPA-01–03) |
| PAE02 | `hsTranscriptDate`: os formatos do RPA-04, sem data e data impossível; o aviso aparece, "Usar esta data" corrige e some (RPA-04) |
| PAE03 | `hsPlanLines` e `hsParseAction`: tabela da §4.2, negrito, marcador, campos em linhas separadas, título ignorado, repetida, limites (RPA-05, 07) |
| PAE04 | "CLIENTE TROCADO" avisa e não cria ação (RPA-06) |
| PAE05 | Processar → conferência com os campos certos, inclusive "Cliente (cobrar: …)" → criar → no banco, reunião e tarefas com todos os campos da §2.3 (RPA-10–13, 16, 20, 21) |
| PAE06 | Sem pessoa ou sem data: não cria nada, destaca e foca; depois de preencher, cria (RPA-14) |
| PAE07 | Desmarcar deixa a ação no plano sem tarefa; adicionar depois funciona; cancelar não grava (RPA-15, 16) |
| PAE08 | Duplo clique e ação já adicionada em outra sessão não duplicam; sem tarefas carregadas, não grava (RPA-17) |
| PAE09 | Selo nas três telas; some ao concluir; a caixa do modal de tarefa liga, desliga e some sem cliente (RPA-22, 23) |
| PAE10 | HTML malicioso na transcrição e na resposta da IA vira texto em todas as telas (RPA-50) |

**Entrega 2**

| Id | O que prova |
|---|---|
| PAE20 | Andamento da reunião com cada combinação de feitas, atrasadas, aguardando e sem tarefa (RPA-30) |
| PAE21 | "Ficou da última vez" lista só pendentes de outras reuniões; concluir atualiza; entra no prompt (RPA-31, 32) |
| PAE22 | Linha na carteira; a nota do cliente não muda (RPA-33) |
| PAE23 | Bloco da CEO View: ordem, limite de 8, clique abre a reunião, atualiza com mudança de outra sessão; `staff` não vê (RPA-34, 35) |
| PAE24 | Agenda Mensal e calendário mostram a reunião do cliente; editar e excluir refletem; `fluxo/meetings` não muda (RPA-40, 41) |

TKE06 a TKE10 passam a criar as tarefas pela conferência, com as mesmas
verificações de banco, e cobrem o plano no formato antigo (RPA-24). TKE05 não
muda. Antes de cada merge: `npm run check`,
`test:rules` e `test:e2e` inteiro, e prints da conferência (claro, escuro e
celular, RPA-52). RPA-51 e RPA-53 são conferidos na revisão do diff.

Manual, com o usuário: uma reunião real, do Gemini até as tarefas, nas IAs que
a equipe usa.

## 8. Decisões

**Já decididas pelo usuário (2026-12-20)**: manter o caminho copiar e colar, em
qualquer IA; o texto do prompt; trabalhar com as anotações do Gemini; spec e
plano aprovados antes do código.

**Confirmadas na aprovação (2026-12-20)**

| # | Decisão | Muda o quê |
|---|---|---|
| D1 | Prazo sem data fica **em branco** para a pessoa preencher | Em 2026-12-10 a decisão foi usar o dia em que foi adicionada |
| D2 | Sem responsável reconhecido fica **em branco** | Hoje cai em quem clicou |
| D3 | Acrescentar ao prompt aprovado dois blocos: anotações do cliente (Entrega 1) e o que já é tarefa (Entrega 2) | O texto aprovado não tinha os blocos; as anotações já vão no prompt de hoje |
| D4 | Publicar em duas entregas | — |

## 9. Interfaces congeladas

- Funções globais: `hsBuildPlanPrompt({ name, segment, date, team, notes, open, transcript })`,
  `hsTranscriptDate(text)`, `hsPlanLines(raw) → { actions, wrongClient, skipped }`,
  `hsParseAction(text)`, `hsOpenReview(clientId, meeting, texts, source)`,
  `hsConfirmReview()`, `hsPlanStats(c, m) → { total, done, late, waiting, missing }`,
  `hsOpenMeetingOf(clientId, meetingId)`.
- Seletores (`data-testid`): `plan-date-hint`, `plan-date-use`, `review-modal`,
  `review-head`, `review-row`, `review-include`, `review-title`,
  `review-owner`, `review-date`, `review-client`, `review-error`,
  `review-confirm`, `review-cancel`, `task-waiting` (selo),
  `task-waiting-input`, `plan-progress`, `plan-previous`, `hs-card-plans`,
  `ceo-plans`, `ceo-plans-row`, `month-client-meeting`.
- `Task.waitingClient` (booleano, opcional).
