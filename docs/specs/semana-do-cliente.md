# Spec — Semana do Cliente (acompanhamento semanal de tráfego)

- **Status**: **aprovada pelo usuário para implementação da Leva 1**
  (2026-12-07), com os padrões da §8. A Leva 2 (§2.3) só está esboçada e ganha
  requisitos detalhados nesta spec antes de começar.
- **Origem**: conversa com o usuário em 2026-12-07, a partir da planilha
  "[Contribuição] Acompanhamento geral clientes tráfego" (aba "Rotinas" e abas
  "Cliente 01" a "Cliente 10"). Respostas do usuário: nome **"Semana do
  Cliente"**; resumo por **copiar e colar na IA** que a pessoa quiser; rotina
  como **checklist que a pessoa marca**; **todos veem e preenchem**; os 3
  objetivos são fixos por enquanto, com **espaço para acrescentar outros**
  depois.
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas CW0–CW9.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml), schemas `ClientWeek*` (v1.3.0, na CW0).

## 1. Visão geral

**Problema.** O acompanhamento semanal dos clientes de tráfego vive numa
planilha que repete o mesmo bloco à mão: 12 meses × 3 objetivos × 5 semanas
em cada aba de cliente. A rotina da semana (o que o cliente recebe e o que a
agência faz em cada dia) está só descrita, sem marcar o que foi feito. A
coluna de CPA tem fórmulas quebradas (`#REF!`, `#DIV/0!`). O resumo de sexta
é montado copiando um texto pronto para o ChatGPT e preenchendo à mão.

**Solução.** Uma aba **"Semana do Cliente"**. A pessoa escolhe a semana e
vê todos os clientes acompanhados num painel: quanto da rotina já foi feito,
o que está atrasado, se os números foram preenchidos e se o resumo foi
enviado. Clicando num cliente, ela marca a rotina, preenche os números de
cada objetivo e copia um texto pronto para colar na IA. O custo por
resultado é calculado sozinho.

**Usuários e papéis.** Todo membro ativo (`ceo` e `staff`) vê e preenche
tudo. Não há dado exclusivo de CEO nesta aba.

**Limites aceitos pelo usuário.**

- O Fluxo **não chama nenhuma IA**: só copia o texto para a área de
  transferência; a pessoa cola no ChatGPT, Claude ou outra de sua escolha
  (plano gratuito, sem chave paga).
- O Fluxo **não envia mensagem** ao cliente nem lê dados das plataformas de
  anúncio; os números são digitados pela pessoa.
- Os clientes são os do **Health Score** (`fluxo_clients`); cliente novo é
  cadastrado lá primeiro.

**Linguagem do domínio** (usar estes nomes na interface e no código):

| Termo na interface | Identificador | Significado |
|---|---|---|
| Cliente acompanhado | `ClientWeekProfile` / `profile` | Cliente do Health Score que entrou na Semana do Cliente, com a sua ficha |
| Ficha do cliente | `profile.goals` | Para cada objetivo: se vale para o cliente, desafio, campanhas, acompanhamento detalhado e estratégias |
| Objetivo | `goal` | Seguidores, Mensagens ou Ser mais conhecido (catálogo `CW_GOALS`, §4.3) |
| Semana | `ClientWeek` / `week` | Uma semana de um cliente: rotina marcada e números de cada objetivo |
| Rotina | `checklist` | Itens fixos de segunda a sexta (catálogo `CW_CHECKLIST`, §4.4) que a pessoa marca |
| Números do objetivo | `ClientWeekEntry` / `entry` | Teste, criativos, solicitação ao cliente, resultado, investimento… de um objetivo numa semana |
| Custo | derivado | Investimento ÷ resultado (ou por mil, §4.3); nunca gravado |

## 2. Requisitos

### 2.1 Funcionais — Leva 1

**Navegação e semana**

| ID | Requisito |
|---|---|
| RCW-01 | Item **"Semana do Cliente"** na barra lateral, seção "Principal", logo **depois de "Social Media"** e de "Aprovação - Social Media" (`data-page="clientweek"`). Visível para todo membro ativo. Título do topo: "Semana do Cliente". |
| RCW-02 | **Seletor de semana** no topo da página: setas "Semana anterior" e "Próxima semana", botão "Hoje" e o rótulo **"<Mês> · Semana <N> · <dd/mm> a <dd/mm>"** (segunda a sexta), ex.: "Dezembro · Semana 2 · 07/12 a 11/12". Abre na semana de hoje. A semana escolhida vale para o painel e para o cliente aberto até sair da sessão. |
| RCW-03 | **Semana do mês**: a semana vai de segunda a domingo e **pertence ao mês da sua quinta-feira** (onde cai a maior parte dos dias úteis). As semanas de um mês são numeradas de 1 a 4 ou 5, em ordem. Regras e exemplos na §4.5. |
| RCW-04 | No celular, o item aparece no menu lateral; a barra inferior não muda. |

**Painel da semana (lista de clientes)**

| ID | Requisito |
|---|---|
| RCW-05 | A página abre no **painel**: uma linha por cliente acompanhado e ativo, com nome, **rotina** ("5/12" e barra de progresso), **atrasados** (quantidade, em vermelho; nada quando zero), **números** (uma bolinha por objetivo ativo: cheia quando preenchido, §4.2) e **resumo enviado** (✓ quando o item `fri_summary_sent` está marcado). |
| RCW-06 | Ordem do painel: mais atrasados primeiro; empate em ordem alfabética do nome. |
| RCW-07 | Botão **"＋ Acompanhar cliente"** na página (e no botão de ação do topo e no FAB do celular com a página aberta) abre a **ficha** vazia com a escolha do cliente (RCW-15). |
| RCW-08 | **Vazio**: sem cliente acompanhado → "Nenhum cliente acompanhado ainda. Clique em "＋ Acompanhar cliente" para começar." Sem cliente no Health Score → "Cadastre o cliente no Health Score primeiro." e o botão fica desabilitado. |
| RCW-09 | Clicar numa linha abre o **cliente** (RCW-10) na mesma semana. |

**Cliente aberto**

| ID | Requisito |
|---|---|
| RCW-10 | Cabeçalho com o nome do cliente, botão **"← Todos os clientes"** (volta ao painel) e **sub-abas** "Semana" (padrão), "Mês" e "Ficha". O seletor de semana continua valendo. |

**Rotina da semana (checklist)**

| ID | Requisito |
|---|---|
| RCW-11 | Na sub-aba Semana, a rotina aparece **por dia** (Segunda a Sexta) e, em cada dia, em dois grupos: **"Para o cliente"** e **"Na agência"**, com os itens do catálogo `CW_CHECKLIST` (§4.4), cada um com uma caixa de marcar. |
| RCW-12 | **Marcar ou desmarcar** grava na hora (sem botão Salvar), partindo do estado mais recente da semana (§3.3), para não apagar o que outra pessoa marcou ou preencheu. |
| RCW-13 | **Atrasado**: item não marcado de um dia que já passou (semana anterior à de hoje; ou semana de hoje com o dia da semana de hoje depois do dia do item) aparece com a marca **"atrasado"**. Semana futura nunca tem atrasado. É essa a contagem do painel (RCW-05). |

**Números da semana**

| ID | Requisito |
|---|---|
| RCW-14 | Na sub-aba Semana, um **cartão por objetivo** (os ativos na ficha e os que já têm números nesta semana, na ordem do `CW_GOALS`) mostra os campos preenchidos e o **custo calculado** (§4.3; "—" quando falta resultado ou investimento, ou quando o resultado é zero). Botão **"Preencher números"** abre o modal "Números da semana" com uma seção por objetivo. Campos e limites na §4.2 e §4.7. |
| RCW-15 | **Validar** ao salvar, com as mensagens exatas (prefixo = rótulo do objetivo): investimento negativo ou não numérico → **"<Objetivo>: o investimento precisa ser um número igual ou maior que zero."**; resultado que não é inteiro ≥ 0 → **"<Objetivo>: o resultado precisa ser um número inteiro igual ou maior que zero."**; criativos fora de 0–999 ou não inteiro → **"<Objetivo>: a quantidade de criativos precisa ser um número inteiro de 0 a 999."** Nada é gravado enquanto houver erro. Campo vazio é permitido (fica `null` ou `""`). |
| RCW-16 | **Salvar** troca só os objetivos que a pessoa mexeu, partindo do estado mais recente da semana (§3.3), e avisa **"Semana salva"**. Fechar (Cancelar, Esc, clique fora) com alterações não salvas pergunta **"Descartar as alterações desta semana?"**. |
| RCW-17 | **Melhor criativo** e **Acompanhamento detalhado** (ficha): se o texto inteiro for um link que passa por `hsSafeUrl`, aparece clicável (nova aba, `rel="noopener noreferrer"`); senão, como texto. |

**Ficha do cliente**

| ID | Requisito |
|---|---|
| RCW-18 | Modal **"Ficha do cliente"**. Ao acompanhar um cliente novo, o primeiro campo é **Cliente**: lista do Health Score em ordem alfabética, sem os já acompanhados ativos; os que foram parados aparecem como "<Nome> (parado)" e, escolhidos, voltam com a ficha antiga. Em ficha existente o cliente não muda. |
| RCW-19 | Para **cada objetivo** do `CW_GOALS`: caixa **"Este cliente tem esse objetivo"** e os campos **Desafio**, **Campanhas utilizadas**, **Acompanhamento detalhado** e **Estratégias** (§4.1). Cliente novo começa com os 3 objetivos marcados. |
| RCW-20 | **Validar**: sem cliente → **"Escolha o cliente."**; nenhum objetivo marcado → **"Escolha pelo menos um objetivo."** Salvar grava a ficha e avisa **"Ficha salva"**; cliente novo entra no painel. Fechar com alterações pergunta **"Descartar as alterações da ficha?"**. |
| RCW-21 | A sub-aba **Ficha** mostra a ficha em modo leitura (só os objetivos marcados) com o botão "Editar ficha". |
| RCW-22 | **Parar de acompanhar** (botão na ficha existente), com `confirm`: **"Parar de acompanhar <Cliente>? O histórico continua guardado e dá para voltar depois."** Grava `active: false`; o cliente sai do painel e o histórico fica. Ninguém apaga fichas nem semanas pelo app. |

**Mês**

| ID | Requisito |
|---|---|
| RCW-23 | A sub-aba **Mês** mostra o mês da semana escolhida: uma **tabela por objetivo** (os ativos e os que têm números no mês), com uma linha por semana do mês ("Semana 1 · 30/11") e as colunas: Teste, Resultado do teste, Criativos, Melhor criativo, Solicitação ao cliente, Ação do cliente, <Resultado>, Investimento, <Custo> e Observação. Célula vazia → "—". |
| RCW-24 | Linha de **total do mês** em cada tabela: soma de criativos, soma do resultado, soma do investimento e custo do mês (soma do investimento ÷ soma do resultado, com o mesmo fator da §4.3). |
| RCW-25 | Clicar numa linha de semana leva para aquela semana na sub-aba Semana. No celular a tabela rola de lado. |

**Copiar para a IA**

| ID | Requisito |
|---|---|
| RCW-26 | Botão **"Copiar para IA"** na sub-aba Semana: copia para a área de transferência o texto do modelo da §4.6 (instrução + dados da semana + comparação com a semana anterior + ações marcadas) e avisa **"Texto copiado. Cole na IA que preferir."** |
| RCW-27 | Semana sem nenhum número preenchido e sem item marcado → aviso **"Preencha a semana antes de copiar."** e nada é copiado. Falha do clipboard → **"Não foi possível copiar."** |

**Tempo real e sessão**

| ID | Requisito |
|---|---|
| RCW-28 | Fichas e semanas alteradas por outra pessoa aparecem sem recarregar (painel, rotina, cartões, mês). Nada é redesenhado com um modal aberto; atualiza ao fechar. |
| RCW-29 | Só lê e grava com sessão válida. Ao sair: para de ouvir o banco, zera estado (semana, cliente aberto, sub-aba) e apaga os caches locais (`fluxo_cw_profiles`, `fluxo_cw_weeks`, já cobertos pela limpeza das chaves `fluxo_*`). |

### 2.2 Não funcionais

| ID | Requisito |
|---|---|
| RNCW-01 | **Segurança de texto**: todo texto vindo de dados passa por `escHtml`; campos longos com `white-space: pre-wrap`, nunca como HTML; links só por `hsSafeUrl`; nenhum `onclick` montado com dado — linhas, itens e cartões levam só `data-client-id`, `data-goal-id`, `data-item-id` ou `data-week-start`, e o handler busca pelo id. |
| RNCW-02 | **Autorização nas regras**: só membro ativo lê e grava; ids de documento validados; ninguém apaga (§5.2). |
| RNCW-03 | **Sem dependências novas**: reaproveitar `fbWrite`, `syncTrack`, `parseStored`, `persistCachedData`, `loadCachedArray`, `escHtml`, `hsSafeUrl`, `hsCopyText`, `hsToday`, `hsFmtDate`, `getMonday`/`addDays` (com datas locais), `toast`, `activePeople`, `meId`, `clients`. Nenhum script ou CDN novo; o import do Firestore ganha só `query`, `where` e `documentId`, na mesma versão 10.12.0. |
| RNCW-04 | **Visual**: tokens da identidade VRA nos dois temas; sem cor fixa nova. Mesmo padrão de cabeçalho, barra de ferramentas, modal e sub-abas da Social Media. |
| RNCW-05 | **Edição mínima** no `public/index.html` (pontos da §3.2). Identificadores em inglês com prefixo `cw`; interface em pt-BR. |
| RNCW-06 | **LGPD**: só os campos da §4. Aviso no modal de números, abaixo de Observação: "Não registre dados pessoais de clientes ou do público." Nada de dado da aba em `console.*` (só `e.code`/`e.name`). |
| RNCW-07 | **Leituras do plano gratuito**: o app lê só as semanas do mês aberto (mais a anterior a ele), nunca a coleção inteira (§3.3). Com 30 clientes, painel e mês sem travar (uma montagem de `innerHTML` por render). |

### 2.3 Leva 2 (esboço — detalhar aqui antes de começar)

| Onda | O que entra | Notas para a spec |
|---|---|---|
| **CW8** | **Objetivos novos pela tela** (rótulo, nome do resultado, custo por 1 ou por mil); editar os itens da rotina e o texto da instrução da IA | Catálogo em `fluxo_cw_settings/catalog`; os ids antigos continuam valendo, então nada migra (§4.3) |
| **CW9** | **Aviso no Dashboard** ("2 clientes sem resumo enviado", "5 itens atrasados"); **exportar o mês** para mandar ao cliente | Exportação em texto/CSV gerado no navegador, sem servidor |

Também fora da Leva 1: integração com as plataformas de anúncio, gráfico de
evolução, responsável por cliente, itens de rotina por cliente, envio
automático de mensagem.

## 3. Design técnico

### 3.1 Armazenamento

Duas coleções novas, um documento por item, no envelope de sempre
(`StoredDocument`: `{ data, updatedBy, updatedAt }`):

| Coleção | Id do documento | Conteúdo (`data`) | Quem grava |
|---|---|---|---|
| `fluxo_cw_profiles/{clientId}` | `String(client.id)` do Health Score | `ClientWeekProfile` (§4.1) | qualquer membro ativo |
| `fluxo_cw_weeks/{weekId}` | `<segunda-feira AAAA-MM-DD>_<clientId>`, ex.: `2026-12-07_1733500000123` | `ClientWeek` (§4.2) | qualquer membro ativo |

- **Por que a ficha não vai dentro do documento do Health Score**: o Health
  Score grava o cliente inteiro (`hsPersist`); duas abas gravando o mesmo
  documento se sobrescreveriam. Mesmo motivo do `fluxo_sm_brands` previsto na
  Social Media.
- **Por que um documento por semana de cliente**: quem marca a rotina e quem
  preenche números não se sobrescrevem em semanas ou clientes diferentes; o
  documento fica pequeno (poucos KB).
- **Por que a data vem primeiro no id**: o app lê as semanas de **todos** os
  clientes num intervalo de datas com uma consulta só, pela ordem do id
  (§3.3), sem precisar de campo fora do envelope (as regras só aceitam
  `data`, `updatedBy` e `updatedAt`).

### 3.2 Pontos de mudança no `public/index.html`

| Onde | O que muda |
|---|---|
| Módulo do Firebase | import do Firestore ganha `query`, `where`, `documentId` (10.12.0); `window._fb` passa a expô-los |
| Barra lateral, seção "Principal" | Item `data-page="clientweek"` (`data-testid="nav-clientweek"`) **depois** do `smapproval` |
| Páginas | `#page-clientweek`: seletor de semana, `#cwBoard` (painel) e `#cwDetail` (cliente aberto, com sub-abas Semana/Mês/Ficha) |
| Modais | `#cwNumbersModal` (números da semana) e `#cwProfileModal` (ficha), restaurados no logout pelo `sessionTemplates` |
| Estado global | `cwProfiles` (mapa por `clientId`), `cwWeeks` (mapa por `weekId`), `cwWeekStart`, `cwClientId`, `cwTab`, `cwWeeksUnsub`, `cwRangeKey`, rascunhos dos modais |
| `showPage` / `renderCurrentPage` | título e render da página `clientweek` |
| `updateTopbarAction` | página `clientweek` → "＋ Acompanhar cliente" (e FAB no celular) |
| `startSessionUi` / `stopSession` | carregar e zerar caches e estado; `stopSession` também chama `cwWeeksUnsub` |
| `syncFromFirebase` | listener de `fluxo_cw_profiles` (coleção inteira) e listener de `fluxo_cw_weeks` **por intervalo** (§3.3) |
| CSS | prefixo `.cw-`; reaproveita sub-abas, modal e cartões da Social Media |

### 3.3 Leitura e escrita

- **Fichas**: `onSnapshot(collection(db, 'fluxo_cw_profiles'))`, empurrado em
  `syncUnsubscribers`, no padrão do listener de `fluxo_deals` (`parseStored`
  com leitor tolerante, documento cujo `data.clientId` difere do id é
  descartado, não apaga o local por snapshot vazio do cache, só redesenha e
  regrava cache quando a lista mudou).
- **Semanas, por intervalo**: ao abrir a página e sempre que o **mês** da
  semana escolhida mudar, o app troca o listener:
  `onSnapshot(query(collection(db, 'fluxo_cw_weeks'), where(documentId(), '>=', from), where(documentId(), '<', to)))`,
  com `from` = primeira segunda-feira do mês − 7 dias (para a comparação com a
  semana anterior) e `to` = última segunda-feira do mês + 7 dias, ambos
  `AAAA-MM-DD` (§4.5). O listener anterior é desligado (`cwWeeksUnsub`). Em
  dezembro de 2026: `from = '2026-11-23'`, `to = '2027-01-04'`. As semanas
  recebidas **somam** ao mapa `cwWeeks` (semanas de outros meses já vistas na
  sessão continuam no mapa).
- **Leitores tolerantes**: `isClientWeekProfileData` (objeto com `clientId`
  texto não vazio e `goals` lista) e `isClientWeekData` (objeto com `id`,
  `clientId` e `weekStart` textos, `id === weekStart + '_' + clientId`,
  `weekStart` numa segunda-feira); campos ausentes ganham os padrões da §4.
  **Itens desconhecidos são preservados**: `goalId` fora do `CW_GOALS` e id de
  rotina fora do `CW_CHECKLIST` não aparecem na tela, mas continuam no
  documento ao gravar (um navegador com versão antiga não apaga dado de versão
  nova).
- **Escrita da semana — sempre partindo do mais recente**:
  - **Marcar item** (RCW-12): pega `cwWeeks[weekId]` atual (ou uma semana
    vazia), liga/desliga o id em `checklistDone` e grava com
    `fbWrite(['fluxo_cw_weeks', weekId], week)`.
  - **Salvar números** (RCW-16): ao abrir o modal, guarda os valores de cada
    objetivo; ao salvar, compara e pega **só os objetivos alterados**; parte de
    `cwWeeks[weekId]` **no momento de salvar** (já atualizado pelo listener),
    troca as entradas desses objetivos e grava o documento inteiro.
  - Resultado: duas pessoas em partes diferentes da mesma semana (uma marca a
    rotina, outra preenche Mensagens; ou uma preenche Seguidores e outra
    Mensagens) não se apagam, salvo se gravarem no mesmo segundo. **Mesmo
    objetivo** editado por duas pessoas ao mesmo tempo: a última gravação
    vence (aceito, como nas outras abas).
- **Escrita da ficha**: `fbWrite(['fluxo_cw_profiles', clientId], profile)`,
  documento inteiro, montado a partir do estado mais recente.
- **Cache local**: `persistCachedData('fluxo_cw_profiles', …)` e
  `persistCachedData('fluxo_cw_weeks', …)` (lista das semanas do mapa).
- **Ordem de publicação em produção**: **regras primeiro, depois o app**
  (igual à Social Media): as regras novas só acrescentam coleções; o app novo
  sem elas recebe `permission-denied` nos listeners novos.

### 3.4 Threat model rápido (STRIDE)

| Ameaça | Cenário | Mitigação |
|---|---|---|
| **S**poofing | Alguém sem conta lê ou grava acompanhamentos | Regras: `isMember()` em tudo; `updatedBy` = uid garantido pela regra |
| **T**ampering | Documento com id inventado (outra coleção, subcoleção, id gigante) | Regex de id nas regras (§5.2); testes CW04 |
| **T**ampering | XSS armazenado pelos campos de texto ou pelo "link" do melhor criativo | `escHtml` em tudo, texto com `pre-wrap`, `hsSafeUrl` nos links, nenhum handler com dado; E2E CWE13 |
| **T**ampering | Uma pessoa apaga sem querer o que outra preencheu | Gravação que parte do estado mais recente e troca só o que mudou (§3.3); E2E CWE08 |
| **R**epudiation | "Quem preencheu isso?" | `updatedBy` = uid e `updatedAt` do servidor em cada gravação |
| **I**nformation disclosure | Investimento e resultados de clientes expostos | Leitura só para membros ativos; nada em logs; o texto para a IA só sai do app quando a pessoa cola (escolha dela) |
| **D**enial of service | Documento gigante ou leitura da coleção inteira | Limite de 900 000 caracteres nas regras; `maxlength` nos campos; até 20 entradas e 50 itens marcados; listener só do intervalo do mês |
| **E**levation of privilege | Membro apaga histórico | `allow delete: if false` nas duas coleções; "Parar de acompanhar" só desativa |

## 4. Modelo de dados

O app **sempre grava todos os campos** (texto vazio `""`, número vazio `null`).

### 4.1 `ClientWeekProfile` (conteúdo de `fluxo_cw_profiles/{clientId}`)

| Campo | Tipo | Regra | Padrão na leitura |
|---|---|---|---|
| `clientId` | string | = id do documento = `String(client.id)` | — (obrigatório) |
| `active` | boolean | `false` = parou de acompanhar | `true` |
| `goals` | `ClientWeekGoalPlan[]` | até 20, um por `goalId`, sem repetir | `[]` |
| `startedAt` | DateString | dia em que começou a acompanhar | `null` |
| `createdBy` | string | `personId` de quem criou | `""` |

`ClientWeekGoalPlan`:

| Campo | Tipo | Regra |
|---|---|---|
| `goalId` | string | `^[a-z0-9_]{1,40}$`; hoje um id do `CW_GOALS` |
| `enabled` | boolean | "Este cliente tem esse objetivo" |
| `challenge` | string | 0–1 000 (Desafio) |
| `campaigns` | string | 0–1 000 (Campanhas utilizadas) |
| `tracking` | string | 0–1 000 (Acompanhamento detalhado) |
| `strategies` | string | 0–1 000 (Estratégias) |

### 4.2 `ClientWeek` (conteúdo de `fluxo_cw_weeks/{weekId}`)

| Campo | Tipo | Regra | Padrão na leitura |
|---|---|---|---|
| `id` | string | = `weekStart + '_' + clientId` = id do documento | — (obrigatório) |
| `clientId` | string | `String(client.id)` | — (obrigatório) |
| `weekStart` | DateString | segunda-feira da semana | — (obrigatório) |
| `entries` | `ClientWeekEntry[]` | até 20, um por `goalId`, sem repetir | `[]` |
| `checklistDone` | string[] | até 50 ids `^[a-z0-9_]{1,40}$`, sem repetir | `[]` |

`ClientWeekEntry` (números de um objetivo na semana):

| Campo | Tipo | Regra | Rótulo |
|---|---|---|---|
| `goalId` | string | `^[a-z0-9_]{1,40}$` | — |
| `testDone` | string | 0–500 | Teste realizado |
| `testResult` | string | 0–500 | Resultado do teste |
| `newCreatives` | integer \| null | 0–999 | Novos criativos testados |
| `bestCreative` | string | 0–500 | Melhor criativo |
| `clientRequest` | string | 0–500 | Solicitação feita ao cliente |
| `clientAction` | string | 0–500 | Ação tomada pelo cliente |
| `result` | integer \| null | ≥ 0 | rótulo do resultado do objetivo (§4.3) |
| `investment` | number \| null | ≥ 0, arredondado a 2 casas | Investimento (R$) |
| `note` | string | 0–1 000 | Observação |

**Objetivo preenchido** (bolinha cheia no painel): `result` e `investment`
diferentes de `null`.

### 4.3 Objetivos (`CW_GOALS`)

| `id` | Rótulo | Resultado | Custo | Fator |
|---|---|---|---|---|
| `followers` | Seguidores | Novos seguidores | Custo por seguidor | 1 |
| `messages` | Mensagens | Mensagens recebidas | Custo por mensagem | 1 |
| `awareness` | Ser mais conhecido | Alcance | Custo por mil pessoas alcançadas | 1 000 |

**Custo** = `investment ÷ result × fator`, em reais (`toLocaleString('pt-BR',
{ style: 'currency', currency: 'BRL' })`); "—" se algum for `null` ou
`result` = 0. Para acrescentar um objetivo depois basta uma linha nova neste
catálogo (Leva 1) ou a tela da CW8: os documentos guardam o `goalId`, então
nada migra.

### 4.4 Rotina (`CW_CHECKLIST`)

Tirada da aba "Rotinas" da planilha. `day`: 1 = segunda … 5 = sexta.

| `id` | `day` | Grupo | Rótulo |
|---|---|---|---|
| `mon_creative_request` | 1 | Para o cliente | Solicitação de criativos enviada |
| `mon_group_message` | 1 | Para o cliente | Mensagem de início de semana no grupo |
| `mon_cs_message` | 1 | Para o cliente | Mensagem individual do CS |
| `mon_report_prepared` | 1 | Na agência | Relatório elaborado |
| `tue_report_sent` | 2 | Para o cliente | Relatório enviado ao cliente |
| `tue_audience_optimized` | 2 | Na agência | Público e estrutura atualizados e otimizados |
| `wed_creatives_collected` | 3 | Para o cliente | Criativos recebidos ou cobrados |
| `wed_checkin_message` | 3 | Para o cliente | Mensagem para verificar a semana |
| `thu_creatives_optimized` | 4 | Na agência | Criativos otimizados |
| `fri_summary_sent` | 5 | Para o cliente | Resumo da semana enviado no WhatsApp |
| `fri_numbers_filled` | 5 | Na agência | Números da semana preenchidos |
| `fri_creative_request_prepared` | 5 | Na agência | Solicitação de criativos da próxima semana elaborada |

Total da rotina no painel = quantidade de itens deste catálogo (12).

### 4.5 Semanas e meses (datas locais, nunca `toISOString`)

- `cwWeekStart(d)`: segunda-feira da semana do dia `d` (domingo pertence à
  semana que começou na segunda anterior).
- `cwWeekMonth(weekStart)`: mês e ano da **quinta-feira** (`weekStart + 3`).
- `cwWeeksOfMonth(ano, mês)`: segundas-feiras cuja quinta cai no mês, em
  ordem; o número da semana é a posição (1…5).
- Rótulo: "<Mês> · Semana <N> · <segunda dd/mm> a <sexta dd/mm>".

| Entrada | Resultado |
|---|---|
| `cwWeekStart('2026-12-09')` | `'2026-12-07'` |
| `cwWeekStart('2026-12-06')` (domingo) | `'2026-11-30'` |
| Rótulo de `'2026-11-30'` | "Dezembro · Semana 1 · 30/11 a 04/12" |
| Rótulo de `'2026-12-07'` | "Dezembro · Semana 2 · 07/12 a 11/12" |
| `cwWeeksOfMonth(2026, 12)` | `['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']` |
| `cwWeeksOfMonth(2027, 1)` | `['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']` |

### 4.6 Texto para a IA (RCW-26)

```
Aja como um especialista em sucesso do cliente. Quero enviar ao meu cliente uma mensagem semanal com o resumo das ações que fizemos durante a semana. O objetivo da mensagem é que o cliente perceba e veja valor no nosso trabalho e nas ações que realizamos ao longo da semana.
Leve em consideração que o resultado depende de cada objetivo e que temos tipos de ações diferentes.
Faça uma análise real e escreva no formato do WhatsApp, com emojis. Essa mensagem também marca o fim da semana, na sexta-feira.

Cliente: <nome>
Semana: <Mês> · Semana <N> (<dd/mm> a <dd/mm>)

Objetivo: <rótulo do objetivo>
Desafio: <challenge>
Estratégias: <strategies>
Teste realizado: <testDone>
Resultado do teste: <testResult>
Novos criativos testados: <newCreatives>
Melhor criativo: <bestCreative>
Solicitação feita ao cliente: <clientRequest>
Ação tomada pelo cliente: <clientAction>
<rótulo do resultado>: <result> (semana anterior: <result>)
Investimento: R$ <investment> (semana anterior: R$ <investment>)
<rótulo do custo>: R$ <custo> (semana anterior: R$ <custo>)
Observação: <note>

Ações da semana:
• <rótulo de cada item marcado, na ordem do catálogo>
```

- O primeiro parágrafo é a instrução da planilha com a grafia corrigida
  (constante `CW_AI_PROMPT`).
- Um bloco "Objetivo:" por objetivo com algum número ou texto na semana, na
  ordem do `CW_GOALS`; Desafio e Estratégias vêm da ficha.
- Linha com valor vazio não aparece. "(semana anterior: …)" só quando a semana
  anterior (`weekStart − 7`) tem aquele valor. Números com separador
  brasileiro (`1.234`; `R$ 1.234,56`).
- Sem item marcado, o bloco "Ações da semana" não aparece. Texto puro, sem HTML.

### 4.7 Campos e seletores dos modais

**Números da semana** (`#cwNumbersModal`, `data-testid="cw-numbers-modal"`):
uma seção por objetivo com `data-testid="cw-numbers-goal"` e
`data-goal-id="<goalId>"`; dentro dela:

| Rótulo | Campo | Controle | `data-testid` |
|---|---|---|---|
| Teste realizado | `testDone` | `textarea maxlength="500"` | `cw-f-testDone` |
| Resultado do teste | `testResult` | `textarea maxlength="500"` | `cw-f-testResult` |
| Novos criativos testados | `newCreatives` | `input type="number" min="0" max="999" step="1"` | `cw-f-newCreatives` |
| Melhor criativo | `bestCreative` | `input` texto `maxlength="500"` | `cw-f-bestCreative` |
| Solicitação feita ao cliente | `clientRequest` | `textarea maxlength="500"` | `cw-f-clientRequest` |
| Ação tomada pelo cliente | `clientAction` | `textarea maxlength="500"` | `cw-f-clientAction` |
| <Resultado do objetivo> | `result` | `input type="number" min="0" step="1"` | `cw-f-result` |
| Investimento (R$) | `investment` | `input type="number" min="0" step="0.01" inputmode="decimal"` | `cw-f-investment` |
| Observação | `note` | `textarea maxlength="1000"` + aviso LGPD | `cw-f-note` |

Botões: "Salvar" (`cw-numbers-save`), "Cancelar". Mensagem de validação em
`cw-numbers-error`.

**Ficha do cliente** (`#cwProfileModal`, `data-testid="cw-profile-modal"`):

| Rótulo | Campo | Controle | `data-testid` |
|---|---|---|---|
| Cliente * | `clientId` | `select` (só ao acompanhar novo) | `cw-profile-client` |
| Este cliente tem esse objetivo | `enabled` | caixa de marcar com `value` = `goalId`, dentro da seção `cw-profile-goal` (`data-goal-id`) | `cw-goal-enabled` |
| Desafio | `challenge` | `textarea maxlength="1000"` | `cw-p-challenge` |
| Campanhas utilizadas | `campaigns` | `textarea maxlength="1000"` | `cw-p-campaigns` |
| Acompanhamento detalhado | `tracking` | `textarea maxlength="1000"` | `cw-p-tracking` |
| Estratégias | `strategies` | `textarea maxlength="1000"` | `cw-p-strategies` |

Botões: "Salvar" (`cw-profile-save`), "Cancelar", "Parar de acompanhar"
(`cw-profile-stop`, só em ficha existente). Mensagem de validação em
`cw-profile-error`.

## 5. Contratos

### 5.1 Documentos no Firestore

`contracts/openapi.v1.yaml` vai de 1.2.0 para **1.3.0** (só aditivo):
`ClientWeekProfileDocument` (`fluxo_cw_profiles/{clientId}`),
`ClientWeekProfile`, `ClientWeekGoalPlan`, `ClientWeekDocument`
(`fluxo_cw_weeks/{weekId}`), `ClientWeek`, `ClientWeekEntry`.

### 5.2 Regras do Firestore (Onda CW1)

Acrescentar antes do bloco final que nega tudo (e citar esta spec no
comentário do topo):

```
// Semana do Cliente — docs/specs/semana-do-cliente.md §3.1
// Fichas: todo membro ativo lê, cria e edita; ninguém apaga pelo app
// ("Parar de acompanhar" só desativa).
match /fluxo_cw_profiles/{clientId} {
  allow read: if isMember();
  allow create, update: if isMember()
    && clientId.matches('^[A-Za-z0-9_-]{1,64}$')
    && validPayload();
  allow delete: if false;
}

// Semanas: id = <segunda-feira AAAA-MM-DD>_<clientId>.
match /fluxo_cw_weeks/{weekId} {
  allow read: if isMember();
  allow create, update: if isMember()
    && weekId.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}_[A-Za-z0-9_-]{1,64}$')
    && validPayload();
  allow delete: if false;
}
```

## 6. Edge cases e tratamento de erros

| Caso | Comportamento |
|---|---|
| Documento ilegível no banco | Ignorado (ficha ou semana); os outros aparecem |
| Semana sem ficha (cliente nunca acompanhado ou ficha ilegível) | Ignorada no painel |
| Cliente removido do Health Score | Continua no painel como "(cliente removido)"; ficha e histórico abrem normalmente |
| Objetivo desmarcado na ficha com números já gravados | Os números continuam aparecendo nas semanas e no mês em que existem |
| Semana futura | Pode marcar e preencher (planejamento); nunca tem atrasado |
| Mudança de mês no seletor | Troca o listener do intervalo; enquanto carrega, mostra o que já está no mapa |
| Dois navegadores marcando itens diferentes da mesma semana ao mesmo tempo | Os dois ficam, salvo gravação no mesmo instante (§3.3) |
| Mesmo objetivo salvo por duas pessoas | A última gravação vence |
| Vírgula no investimento ("150,50") | O campo numérico do navegador em pt-BR aceita; valor inválido → mensagem da RCW-15 |
| Clipboard indisponível | `hsCopyText` usa o recurso alternativo; se falhar, "Não foi possível copiar." |
| Sem conexão | Gravação pendente e aviso na barra de sincronização (comportamento atual) |
| `permission-denied` (perfil desativado no meio da sessão) | Fluxo atual: `verifyAccessAfterDenied` |

## 7. Plano de testes

### 7.1 Regras (Firestore Emulator) — `tests/rules/`

| ID | Caso | Esperado |
|---|---|---|
| CW01 | Anônimo, logado sem perfil e inativo: get, list, create (payload válido), update e delete em `fluxo_cw_profiles` e `fluxo_cw_weeks` | Nega tudo |
| CW02 | `ceo` e `staff`: get, list, create e update com payload válido nas duas coleções | Permite |
| CW03 | Payload inválido (sem `updatedBy`, `updatedBy` de outro uid, `updatedAt` ≠ `request.time`, chave extra, `data` não texto, `data` de 900 001 caracteres), em create e update, nas duas coleções | Nega |
| CW04 | Ficha com id com espaço, ponto ou 65 caracteres; semana com id sem data (`1733500000123`), só data (`2026-12-07`), data sem cliente (`2026-12-07_`), com ponto ou com cliente de 65 caracteres; subcoleção nas duas | Nega os inválidos; permite ficha com id de 64 caracteres e semana `2026-12-07_` + 64 caracteres |
| CW05 | `ceo` e `staff` apagam ficha e semana existentes | Nega |
| CW06 | `staff` faz a consulta do app: `where(documentId(), '>=', '2026-11-23')` e `where(documentId(), '<', '2027-01-04')` em `fluxo_cw_weeks` | Permite; volta só as semanas do intervalo |
| CW07 | Suíte inteira (R01–R13, X01–X17, K01–K07, SM01–SM09) continua verde | Verde |

### 7.2 Ponta a ponta (Playwright, emuladores) — `tests/e2e/clientweek.spec.ts`

Usuários da fixture: `staff` (Vinicius) e `ceo` (Bruno). Um cliente do Health
Score semeado pelo REST do emulador. Datas fixadas com `page.clock` quando o
caso depende do dia. Dados conferidos pelo REST do emulador.

| ID | Caso | Esperado |
|---|---|---|
| CWE01 | `staff` e `ceo` logados | Ambos veem "Semana do Cliente" logo depois dos itens da Social Media; título do topo "Semana do Cliente" |
| CWE02 | Relógio em 2026-12-09; abrir a página; setas e "Hoje" | Rótulo "Dezembro · Semana 2 · 07/12 a 11/12"; anterior → "Dezembro · Semana 1 · 30/11 a 04/12"; "Hoje" volta |
| CWE03 | Painel vazio; "＋ Acompanhar cliente", escolher o cliente, salvar com os 3 objetivos | Mensagem de vazio antes; depois, linha do cliente com "0/12"; documento em `fluxo_cw_profiles/<id>` com 3 objetivos `enabled`, `active` true e `updatedBy` = uid do `staff` |
| CWE04 | Ficha sem cliente; depois sem nenhum objetivo | Mensagens exatas da RCW-20; nada gravado |
| CWE05 | Abrir o cliente e marcar "Relatório elaborado" | Documento `fluxo_cw_weeks/2026-12-07_<id>` com `mon_report_prepared` em `checklistDone`; painel com "1/12" |
| CWE06 | Relógio numa quarta (2026-12-09), nada marcado | Itens de segunda e terça com "atrasado"; painel com 6 atrasados; semana seguinte sem atrasado |
| CWE07 | Preencher Mensagens: resultado 40, investimento 100 | Cartão com "Custo por mensagem" R$ 2,50; entrada gravada com `result` 40 e `investment` 100; aviso "Semana salva" |
| CWE08 | `staff` abre "Preencher números"; `ceo`, em outra sessão, marca um item da mesma semana; `staff` salva Seguidores | Documento final tem o item marcado pelo `ceo` **e** os números do `staff` |
| CWE09 | Investimento −5; depois resultado 2,5 | Mensagens exatas da RCW-15 com o prefixo do objetivo; nada gravado |
| CWE10 | Duas semanas de dezembro com Mensagens preenchidas (40/100 e 60/200); sub-aba Mês | Tabela de Mensagens com as duas linhas e total 100 mensagens, R$ 300,00, custo R$ 3,00; clicar na linha leva à semana |
| CWE11 | "Copiar para IA" com a semana anterior preenchida (permissão de clipboard concedida) | Texto contém a instrução, o nome do cliente, "Mensagens recebidas: 60 (semana anterior: 40)" e os itens marcados; aviso "Texto copiado. Cole na IA que preferir." |
| CWE12 | "Copiar para IA" numa semana vazia | Aviso "Preencha a semana antes de copiar."; nada copiado |
| CWE13 | Campos com `<img src=x onerror="window.__xss=1">`; melhor criativo `javascript:alert(1)` | Texto literal; `window.__xss` indefinido; o melhor criativo não vira link |
| CWE14 | "Parar de acompanhar" e depois acompanhar de novo pelo "(parado)" | Some do painel; volta com a ficha antiga; documento com `active` false e depois true |

Os E2E de login (E01–E09), do Kanban Comercial (KE01–KE10) e da Social Media
(SE01–SE15) continuam verdes.

### 7.3 Manual (antes de publicar)

Prints com dados fictícios (claro/escuro; 1920, 1440, 1366 e 390 px) do
painel, da semana, do mês e dos dois modais; conferir uma semana completa com
quem cuida do tráfego, se possível.

## 8. Questões em aberto e padrões adotados

| ID | Questão | Padrão adotado (até o usuário dizer outra coisa) |
|---|---|---|
| Q-CW1 | Posição no menu | "Principal", logo depois da Social Media |
| Q-CW2 | A semana que cruza dois meses é de qual mês? | Do mês da quinta-feira (onde cai a maior parte dos dias úteis) |
| Q-CW3 | Custo de "Ser mais conhecido" | Por mil pessoas alcançadas (padrão de mercado; por pessoa daria centavos). Seguidores e Mensagens: por resultado, como na planilha |
| Q-CW4 | Os 12 itens da rotina (§4.4) servem? | Tirados da aba "Rotinas" — **validar com a equipe**; mudar os textos é barato |
| Q-CW5 | Clientes = os do Health Score? | Sim; cliente novo é cadastrado lá primeiro |
| Q-CW6 | Texto da instrução para a IA | O da planilha, com a grafia corrigida; editar pela tela fica para a CW8 |
| Q-CW7 | Apagar semana ou ficha | Ninguém apaga pelo app; "Parar de acompanhar" guarda o histórico |
| Q-CW8 | Quando o objetivo conta como "preenchido" no painel | Resultado e investimento preenchidos |

## 9. Interfaces congeladas

Combinados que as ondas paralelas (CW1 regras, CW2/CW3/CW4 tela, CW5 E2E) usam
sem conversar entre si. Mudar exige atualizar esta seção **antes**, pelo
manager.

- Coleções `fluxo_cw_profiles/{clientId}` e `fluxo_cw_weeks/{weekId}` (id
  `AAAA-MM-DD_<clientId>`), envelope `StoredDocument`, `ClientWeekProfile`
  (§4.1) e `ClientWeek` (§4.2); ids do `CW_GOALS` (§4.3) e do `CW_CHECKLIST`
  (§4.4); regra de semana e mês (§4.5).
- Página `#page-clientweek` / `data-page="clientweek"` (título "Semana do
  Cliente").
- Mensagens exatas das RCW-08, RCW-15, RCW-16, RCW-20, RCW-22, RCW-26 e RCW-27.
- Seletores `data-testid` (além dos da §4.7):

| `data-testid` | Elemento |
|---|---|
| `nav-clientweek` | Item da barra lateral |
| `cw-week-prev`, `cw-week-next`, `cw-week-today`, `cw-week-label` | Seletor de semana |
| `cw-add-client` | "＋ Acompanhar cliente" da barra de ferramentas |
| `cw-empty` | Mensagem de painel vazio |
| `cw-board` | Contêiner do painel |
| `cw-row` | Cada linha do painel, com `data-client-id`; dentro dela `cw-row-progress` (texto "n/12"), `cw-row-late` (quantidade; ausente quando zero), `cw-row-numbers` (bolinhas, cada uma com `data-goal-id` e `data-filled="true\|false"`) e `cw-row-summary` (presente quando o resumo foi enviado) |
| `cw-detail` | Contêiner do cliente aberto; `cw-back` ("← Todos os clientes") |
| `cw-tab-week`, `cw-tab-month`, `cw-tab-profile` | Sub-abas |
| `cw-check` | Cada caixa da rotina, com `data-item-id`; o item atrasado tem `data-late="true"` e o texto "atrasado" |
| `cw-goal-card` | Cartão de objetivo na semana, com `data-goal-id`; custo em `cw-cost` |
| `cw-edit-numbers` | "Preencher números" |
| `cw-copy-ai` | "Copiar para IA" |
| `cw-month` | Contêiner do mês; tabelas `cw-month-table` (`data-goal-id`), linhas `cw-month-row` (`data-week-start`), total `cw-month-total` |
| `cw-profile-view`, `cw-edit-profile` | Ficha em modo leitura e o botão "Editar ficha" |
