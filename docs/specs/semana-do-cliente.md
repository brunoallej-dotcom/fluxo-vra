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
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml), schemas `ClientWeek*` (v1.3.0, na CW0; v1.4.0 na Leva 1.1, com o `active` de topo da ficha).
- **Leva 1.1 (2026-12-08)**: botão "Excluir" para tirar o cliente da lista, só CEO (§2.1.1, §3.1.1, §5.2.1; ondas CW10a–CW10d).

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
| RCW-07 | Botão **"＋ Acompanhar cliente"** na página (e no botão de ação do topo e no FAB do celular com a página aberta) abre a **ficha** vazia com a escolha do cliente (RCW-18). |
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
| RCW-12 | **Marcar ou desmarcar** grava na hora (sem botão Salvar) **o estado da caixa** (marcada → o item entra; desmarcada → o item sai; nunca "inverte"), por uma transação que lê a versão do servidor antes de gravar (§3.3), para não apagar o que outra pessoa marcou ou preencheu. A caixa fica desabilitada enquanto grava. |
| RCW-12a | **Semana carregando**: rotina, "Preencher números" e "Copiar para IA" (para não copiar números velhos do cache) ficam **desabilitados** até o listener do intervalo atual entregar uma resposta do servidor (`snap.metadata.fromCache === false`); enquanto isso aparece **"Carregando a semana…"** (`cw-week-loading`), ou, sem internet (`navigator.onLine === false`), **"Sem conexão: a semana fica só para leitura."** no mesmo elemento. Vale ao abrir a página, ao trocar de mês, sem internet e depois de reconectar. |
| RCW-12b | **Falha ao gravar a semana**: sem internet → **"Sem conexão: não foi possível salvar. Tente de novo quando a internet voltar."**; outro erro → **"Não foi possível salvar a semana. Tente de novo."** Nada é gravado e o modal de números continua aberto com o que foi digitado; se a falha acontecer durante a gravação de uma caixa, ela volta ao estado anterior (sem internet antes de clicar, a caixa já está desabilitada pela RCW-12a). O aviso da barra de sincronização **não** diz que algo ficou guardado no navegador. `permission-denied` segue o fluxo atual (`verifyAccessAfterDenied`). |
| RCW-13 | **Atrasado**: item não marcado de um dia que já passou (semana anterior à de hoje; ou semana de hoje com o dia da semana de hoje depois do dia do item, contando segunda = 1 … sábado = 6 e **domingo = 7**) aparece com a marca **"atrasado"**. Semana futura nunca tem atrasado, nem semana cuja sexta-feira é anterior ao `startedAt` da ficha (antes de começar a acompanhar). É essa a contagem do painel (RCW-05). |

**Números da semana**

| ID | Requisito |
|---|---|
| RCW-14 | Na sub-aba Semana, um **cartão por objetivo** (os ativos na ficha e os que já têm números nesta semana, na ordem do `CW_GOALS`) mostra os campos preenchidos e o **custo calculado** (§4.3; "—" quando falta resultado ou investimento, ou quando o resultado é zero). Botão **"Preencher números"** abre o modal "Números da semana" com uma seção por objetivo. Campos e limites na §4.2 e §4.7. |
| RCW-15 | **Validar** ao salvar, com as mensagens exatas (prefixo = rótulo do objetivo): investimento negativo ou não numérico → **"<Objetivo>: o investimento precisa ser um número igual ou maior que zero."**; resultado que não é inteiro ≥ 0 → **"<Objetivo>: o resultado precisa ser um número inteiro igual ou maior que zero."**; criativos fora de 0–999 ou não inteiro → **"<Objetivo>: a quantidade de criativos precisa ser um número inteiro de 0 a 999."** Campo numérico com texto que o navegador não entende (`validity.badInput === true`, que chega como `value` vazio) **não** é campo vazio: conta como inválido e mostra a mensagem daquele campo. Resultado precisa ser inteiro seguro (`Number.isSafeInteger`). Nada é gravado enquanto houver erro. Campo realmente vazio é permitido (fica `null` ou `""`). |
| RCW-16 | **Salvar** troca só os objetivos que a pessoa mexeu, partindo do estado mais recente da semana (§3.3), e avisa **"Semana salva"**. Fechar (Cancelar, Esc, clique fora) com alterações não salvas pergunta **"Descartar as alterações desta semana?"**. |
| RCW-17 | **Melhor criativo** e **Acompanhamento detalhado** (ficha): se o texto inteiro (sem espaços nas pontas) for um link que passa por `hsSafeUrl` **e não tem espaço no meio**, aparece clicável (nova aba, `target="_blank"`, `rel="noopener noreferrer"`, `href` com `escHtml`); senão, como texto. |

**Ficha do cliente**

| ID | Requisito |
|---|---|
| RCW-18 | Modal **"Ficha do cliente"**. Ao acompanhar um cliente novo, o primeiro campo é **Cliente**: lista do Health Score em ordem alfabética, sem os já acompanhados ativos; os que foram excluídos da lista aparecem como "<Nome> (excluído)" e, escolhidos, voltam com a ficha antiga (qualquer membro pode trazer de volta, RCW-33). Em ficha existente o cliente não muda. |
| RCW-19 | Para **cada objetivo** do `CW_GOALS`: caixa **"Este cliente tem esse objetivo"** e os campos **Desafio**, **Campanhas utilizadas**, **Acompanhamento detalhado** e **Estratégias** (§4.1). Cliente novo começa com os 3 objetivos marcados. |
| RCW-20 | **Validar**: sem cliente → **"Escolha o cliente."**; nenhum objetivo marcado → **"Escolha pelo menos um objetivo."**; mais de 20 objetivos na ficha (só possível com ids desconhecidos de versão futura) → **"A ficha pode ter até 20 objetivos."** Salvar grava a ficha e avisa **"Ficha salva"**; cliente novo entra no painel. Fechar com alterações pergunta **"Descartar as alterações da ficha?"**. |
| RCW-21 | A sub-aba **Ficha** mostra a ficha em modo leitura (só os objetivos marcados) com o botão "Editar ficha". |
| RCW-22 | ~~Parar de acompanhar~~ (botão no modal da ficha): **substituído pela RCW-30** (Leva 1.1, 2026-12-08). Ninguém apaga fichas nem semanas do banco pelo app. |

**Mês**

| ID | Requisito |
|---|---|
| RCW-23 | A sub-aba **Mês** mostra o mês da semana escolhida: uma **tabela por objetivo** (os ativos e os que têm números no mês), com uma linha por semana do mês ("Semana 1 · 30/11") e as colunas: Teste, Resultado do teste, Criativos, Melhor criativo, Solicitação ao cliente, Ação do cliente, <Resultado>, Investimento, <Custo> e Observação. Célula vazia → "—". |
| RCW-24 | Linha de **total do mês** em cada tabela: soma de criativos, soma do resultado, soma do investimento e custo do mês (soma do investimento ÷ soma do resultado, com o mesmo fator da §4.3). |
| RCW-25 | Clicar numa linha de semana leva para aquela semana na sub-aba Semana; pelo teclado, o rótulo "Semana N · dd/mm" é um botão (a linha continua linha de tabela, sem `role`). No celular a tabela rola de lado. |

**Copiar para a IA**

| ID | Requisito |
|---|---|
| RCW-26 | Botão **"Copiar para IA"** na sub-aba Semana: copia para a área de transferência o texto do modelo da §4.6 (instrução + dados da semana + comparação com a semana anterior + ações marcadas) e avisa **"Texto copiado. Cole na IA que preferir."** |
| RCW-27 | Semana **vazia** (nenhum campo de nenhum objetivo preenchido, número ou texto, e nenhum item marcado) → aviso **"Preencha a semana antes de copiar."** e nada é copiado. Falha do clipboard → **"Não foi possível copiar."** |

**Tempo real e sessão**

| ID | Requisito |
|---|---|
| RCW-28 | Fichas e semanas alteradas por outra pessoa aparecem sem recarregar (painel, rotina, cartões, mês). Nada é redesenhado com um modal aberto; atualiza ao fechar. Mudar só o estado de carregamento (`cwRangeReady`: o `disabled` da rotina e de "Preencher números" e o texto do `cw-week-loading`) **não conta como redesenho**: acontece na hora, mesmo com modal aberto. |
| RCW-29 | Só lê e grava com sessão válida. Ao sair: para de ouvir o banco, zera estado (semana, cliente aberto, sub-aba) e apaga os caches locais (`fluxo_cw_profiles`, `fluxo_cw_weeks`, já cobertos pela limpeza das chaves `fluxo_*`). |

### 2.1.1 Leva 1.1 — Excluir cliente da lista (pedido do usuário, 2026-12-08)

Pedido: "um botão para excluir na Semana do Cliente; lá só dá pra adicionar".
Respostas do usuário: **excluir = tirar o cliente da lista** (o histórico fica
guardado e dá para trazer de volta), e **só os CEOs** excluem, com a regra do
banco garantindo isso.

| ID | Requisito |
|---|---|
| RCW-30 | Na página do cliente aberto (`cw-detail`), ao lado de "← Todos os clientes", botão **"Excluir"** (`cw-exclude`, estilo de perigo discreto, como os outros botões de excluir do app). Só aparece para **CEO** (`iAmCeo()`); para a equipe o botão nem é desenhado. |
| RCW-31 | Clique → `confirm` com o texto exato **"Excluir <Cliente> da Semana do Cliente? O histórico continua guardado e dá para acompanhar de novo depois."** Cancelar não faz nada. Confirmar grava a ficha com `active: false` (§3.1.1), volta ao painel, onde o cliente não aparece mais, e avisa **"Cliente excluído da lista"**. As semanas não mudam. |
| RCW-32 | O botão "Parar de acompanhar" (`cw-profile-stop`) **sai** do modal da ficha: a única forma de tirar um cliente da lista é a RCW-30. |
| RCW-33 | Trazer de volta: "Acompanhar cliente" lista o excluído como "<Nome> (excluído)"; escolhido, volta com a ficha e o histórico antigos e `active: true`. **Qualquer membro** pode (acrescentar continua livre para todos). |
| RCW-34 | Sem internet, ou sem o app pronto (`_fbReady`), o botão não age (mesma guarda das outras gravações da ficha). A gravação é a de sempre da ficha (`fbWrite`, otimista, com o aviso da barra se falhar). |

### 2.2 Não funcionais

| ID | Requisito |
|---|---|
| RNCW-01 | **Segurança de texto**: todo texto vindo de dados passa por `escHtml`, inclusive dentro de atributos e de `href`; campos longos com `white-space: pre-wrap`, nunca como HTML; links só por `hsSafeUrl`; nenhum `onclick` montado com dado — linhas, itens e cartões levam só `data-client-id`, `data-goal-id`, `data-item-id` ou `data-week-start`, e o handler busca pelo id. |
| RNCW-02 | **Autorização nas regras**: só membro ativo lê e grava; ids de documento validados; ninguém apaga (§5.2). |
| RNCW-03 | **Sem dependências novas**: reaproveitar `fbWrite`, `syncTrack`, `parseStored`, `persistCachedData`, `loadCachedArray`, `escHtml`, `hsSafeUrl`, `hsCopyText`, `hsToday`, `hsFmtDate`, `getMonday`/`addDays` (com datas locais), `toast`, `activePeople`, `meId`, `clients`. Nenhum script ou CDN novo; o import do Firestore ganha só `query`, `where`, `documentId` e `runTransaction`, na mesma versão 10.12.0. **Datas**: nunca passar `'AAAA-MM-DD'` para `new Date()` nem para `getMonday` (o navegador lê como UTC e, no Brasil, vira o dia anterior) e nunca usar `fmt()` (usa `toISOString`): monte as datas com `new Date(ano, mês − 1, dia)` e formate com os getters locais, como `hsToday`. |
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

### 3.1.1 `active` fora do JSON (Leva 1.1)

As regras do Firestore não conseguem ler dentro do texto JSON do campo
`data`. Para a regra garantir que **só CEO tira um cliente da lista**, a ficha
ganha um campo de topo, fora do JSON:

`fluxo_cw_profiles/{clientId}` = `{ data, updatedBy, updatedAt, active }`,
com `active` booleano.

- **Fonte da verdade**: o `active` **de topo**. Leitura: `snap.data().active`
  se for booleano; se faltar (fichas gravadas antes da Leva 1.1), vale
  **`true`**. O `active` de dentro do JSON passa a ser **ignorado na leitura**
  (senão um membro conseguiria "excluir" gravando só o JSON, sem a regra
  ver).
- **Gravação**: toda gravação de ficha manda o `active` de topo e o mesmo valor
  dentro do JSON (compatibilidade com o contrato 1.3.0). `fbWrite` ganha um
  terceiro parâmetro opcional com campos extras de topo
  (`fbWrite(path, value, extra)`); as outras chamadas não mudam.
- **Efeito colateral aceito**: uma ficha parada pelo "Parar de acompanhar"
  antigo (só no JSON, entre 2026-12-07 e a publicação da Leva 1.1) volta a
  aparecer como acompanhada. Um CEO a exclui de novo pelo botão.
- **Regra** (§5.2.1): cria ou edita ficha com `active` ausente ou `true`
  qualquer membro; com `active: false`, só CEO.

### 3.2 Pontos de mudança no `public/index.html`

| Onde | O que muda |
|---|---|
| Módulo do Firebase | import do Firestore ganha `query`, `where`, `documentId` e `runTransaction` (10.12.0); `window._fb` passa a expô-los |
| Barra lateral, seção "Principal" | Item `data-page="clientweek"` (`data-testid="nav-clientweek"`) **depois** do `smapproval` |
| Páginas | `#page-clientweek`: seletor de semana, `#cwBoard` (painel) e `#cwDetail` (cliente aberto, com sub-abas Semana/Mês/Ficha) |
| Modais | `#cwNumbersModal` (números da semana) e `#cwProfileModal` (ficha), restaurados no logout pelo `sessionTemplates` |
| Estado global | `cwProfiles` (mapa por `clientId`), `cwWeeks` (mapa por `weekId`), `cwWeekStart`, `cwClientId`, `cwTab`, `cwWeeksUnsub`, `cwRangeKey`, `cwRangeReady` (o intervalo atual já teve resposta do servidor), rascunhos dos modais |
| `showPage` / `renderCurrentPage` | título e render da página `clientweek` |
| `updateTopbarAction` | página `clientweek` → "＋ Acompanhar cliente" (e FAB no celular) |
| `startSessionUi` / `stopSession` | carregar e zerar caches e estado; `stopSession` também chama `cwWeeksUnsub` |
| `syncFromFirebase` | listener de `fluxo_cw_profiles` (coleção inteira, pequena). O listener de `fluxo_cw_weeks` **por intervalo** nasce na **primeira abertura da página** na sessão (não no login), para gastar menos leituras, e fica ligado até sair (§3.3) |
| CSS | prefixo `.cw-`; reaproveita sub-abas, modal e cartões da Social Media |

### 3.3 Leitura e escrita

- **Fichas**: `onSnapshot(collection(db, 'fluxo_cw_profiles'))`, empurrado em
  `syncUnsubscribers`, no padrão do listener de `fluxo_deals` (`parseStored`
  com leitor tolerante, documento cujo `data.clientId` difere do id é
  descartado, não apaga o local por snapshot vazio do cache, só redesenha e
  regrava cache quando a lista mudou).
- **Semanas, por intervalo**: na primeira abertura da página na sessão e
  sempre que o **mês** da semana escolhida mudar, o app troca o listener:
  `onSnapshot(query(collection(db, 'fluxo_cw_weeks'), where(documentId(), '>=', from), where(documentId(), '<', to)), { includeMetadataChanges: true }, …)`,
  com `from` = primeira segunda-feira do mês − 7 dias (para a comparação com a
  semana anterior) e `to` = última segunda-feira do mês + 7 dias, ambos
  `AAAA-MM-DD` (§4.5). O listener anterior é desligado (`cwWeeksUnsub`). Em
  dezembro de 2026: `from = '2026-11-23'`, `to = '2027-01-04'`. As semanas
  recebidas **somam** ao mapa `cwWeeks` (semanas de outros meses já vistas na
  sessão continuam no mapa). `cwRangeReady` fica `false` ao trocar de
  intervalo e quando chega um snapshot com `fromCache === true`, e só vira
  `true` quando chega um snapshot desse intervalo com
  `snap.metadata.fromCache === false`. A prontidão efetiva (RCW-12a) é
  `cwRangeReady && navigator.onLine`: sem internet ela cai na hora, sem zerar
  o `cwRangeReady` no evento `offline`, que pode ser alarme falso (aí nenhum
  snapshot novo o devolveria a `true` e a tela ficaria presa): o mapa
  pode vir do cache local (de ontem) ou de outro mês, e a tela não deixa agir
  sobre ele. O `includeMetadataChanges: true` é obrigatório: sem ele o
  Firestore não avisa quando só o `fromCache` passa de `true` para `false` (os
  dados do servidor iguais aos do cache, ao reconectar ou na semana que dois
  intervalos vizinhos dividem), e a tela ficaria em "Carregando a semana…" para
  sempre. Snapshot sem documento mudado (`snap.docChanges().length === 0`) só
  atualiza `cwRangeReady` e os controles; não soma ao mapa nem regrava o cache.
- **Leitores tolerantes**: `isClientWeekProfileData` (objeto com `clientId`
  texto não vazio e `goals` lista) e `isClientWeekData` (objeto com `id`,
  `clientId` e `weekStart` textos, `id === snap.id`,
  `id === weekStart + '_' + clientId`, `weekStart` numa segunda-feira);
  campos ausentes ganham os padrões da §4.
  **Itens desconhecidos são preservados**: `goalId` fora do `CW_GOALS` e id de
  rotina fora do `CW_CHECKLIST` não aparecem na tela, mas continuam no
  documento ao gravar (um navegador com versão antiga não apaga dado de versão
  nova).
- **Escrita da semana — transação sobre a versão do servidor**: toda
  gravação de semana passa por uma função só, `cwSaveWeek(weekId, mutate)`,
  que guarda a promise `const p = runTransaction(db, async tx => { … })`, que
  (1) lê o documento
  com `tx.get` (a versão do servidor, não a do mapa); (2) parte dele, ou de
  uma semana vazia se não existir; se existir e estiver ilegível, **não grava**
  e avisa como `syncUnreadable`; (3) aplica `mutate`, que mexe só no que a
  pessoa mudou; (4) grava com `tx.set` no envelope de sempre (`data`,
  `updatedBy` = uid, `updatedAt` = `serverTimestamp()`), o mesmo que as regras
  já exigem. Se outra pessoa gravar no meio, o Firestore repete a transação
  sozinho com a versão nova; por isso **`mutate` é pura**: só calcula a semana
  nova a partir da recebida, sem aviso, sem mexer no DOM nem no rascunho.
  Avisos, redesenho e fechar o modal só depois que `p` resolver.
  - **Indicador e erro**: `cwSaveWeek` passa `p` ao
    `syncTrack(p, { silentError: true })` só para o "Salvando…", e trata o erro
    na própria `p` (`p.catch`), escolhendo a mensagem da RCW-12b por
    `navigator.onLine === false` ou `e.code === 'unavailable'` (sem conexão) ou
    outro código (falha genérica). O `syncTrack` ganha esse parâmetro opcional
    (edição pequena, RNCW-05): com `silentError`, ele só desconta a gravação
    pendente; não marca `SYNC.writeFailed` e não mostra o texto "fica só neste
    navegador" (que seria falso: a transação não guarda nada);
    `permission-denied` continua indo para `verifyAccessAfterDenied`, mas com um
    callback que **não** mostra esse texto (a mensagem da RCW-12b já cobre o
    caso de quem continua membro). As outras chamadas do app não mudam.
  - **Marcar item** (RCW-12): `mutate` coloca o id em `checklistDone` se a
    caixa ficou marcada, ou tira se ficou desmarcada (estado desejado, nunca
    inverter).
  - **Salvar números** (RCW-16): ao abrir o modal, guarda os valores de cada
    objetivo; ao salvar, compara e pega **só os objetivos alterados**; `mutate`
    troca só as entradas desses objetivos e mantém as outras e a rotina.
  - **Sem internet** a transação não roda: a rotina já fica desabilitada
    (RCW-12a); no modal de números, com `navigator.onLine === false` o app nem
    tenta e mostra a mensagem da RCW-12b; se a transação falhar
    (`unavailable`, `failed-precondition` ou outro código), mesma regra. Nada
    fica "pendente" para gravar depois: é isso que impede uma gravação velha de
    desfazer, ao reconectar, o que outra pessoa fez.
  - Custo: 1 leitura a mais por gravação (desprezível no plano gratuito). As
    regras não mudam: o `tx.get` passa pelo `allow read` (`isMember()`).
  - Resultado: duas pessoas em partes diferentes da mesma semana (uma marca a
    rotina, outra preenche Mensagens; ou uma preenche Seguidores e outra
    Mensagens) **não se apagam, mesmo gravando ao mesmo tempo**. **Mesmo
    objetivo** salvo por duas pessoas: a última gravação vence (aceito, como
    nas outras abas).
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
| **T**ampering | Uma pessoa apaga sem querer o que outra preencheu | Transação que lê a versão do servidor e troca só o que mudou; controles desabilitados até a resposta do servidor; nada pendente sem internet (§3.3); E2E CWE08 e CWE16 |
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
| `active` | boolean | `false` = excluído da lista. **Desde a Leva 1.1 vale o `active` de topo do documento (§3.1.1)**; este é gravado igual e ignorado na leitura | `true` |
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
| `result` | integer \| null | 0 a 9 007 199 254 740 991 (`Number.isSafeInteger`) | rótulo do resultado do objetivo (§4.3) |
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

**Custo** = `investment ÷ result × fator`; "—" se algum for `null` ou
`result` = 0. **Dinheiro** sempre por `cwMoney(n)` = `"R$ "` (espaço comum) +
`n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })`,
ex.: `R$ 2,50`, `R$ 1.234,56`; zero aparece (`R$ 0,00`), não é vazio.
Quantidades por `n.toLocaleString('pt-BR')` (`1.234`). Para acrescentar um objetivo depois basta uma linha nova neste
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
- Dia da semana do item atrasado (RCW-13): segunda = 1 … sábado = 6,
  domingo = 7 (`getDay() || 7`).
- Armadilha: `new Date('2026-12-09')` é meia-noite **UTC** (no Brasil, 08/12
  às 21h); `fmt(getMonday(new Date('2026-12-09')))` dá `'2026-12-08'`. Ver a
  regra de datas da RNCW-03.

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
Investimento: <cwMoney(investment)> (semana anterior: <cwMoney(investment)>)
<rótulo do custo>: <cwMoney(custo)> (semana anterior: <cwMoney(custo)>)
Observação: <note>

Ações da semana:
• <rótulo de cada item marcado, na ordem do catálogo>
```

- O primeiro parágrafo é a instrução da planilha com a grafia corrigida
  (constante `CW_AI_PROMPT`).
- Um bloco "Objetivo:" por objetivo com algum número ou texto na semana, na
  ordem do `CW_GOALS`; Desafio e Estratégias vêm da ficha.
- Linha com valor vazio não aparece (zero não é vazio). "(semana anterior: …)"
  só quando a semana anterior (`weekStart − 7`) tem aquele valor. Quantidades
  e dinheiro como na §4.3 (`1.234`; `R$ 1.234,56`, com espaço comum).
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

Botões: "Salvar" (`cw-profile-save`) e "Cancelar". O "Parar de acompanhar"
(`cw-profile-stop`) saiu na Leva 1.1 (RCW-32). Mensagem de validação em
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

### 5.2.1 Regras da ficha na Leva 1.1 (substitui o bloco de `fluxo_cw_profiles` acima)

```
// Envelope da ficha: o de sempre mais o `active` de topo, opcional (§3.1.1).
function validCwProfilePayload() {
  let d = request.resource.data;
  return d.keys().hasOnly(['data', 'updatedBy', 'updatedAt', 'active'])
    && (!('active' in d) || d.active is bool)
    && d.data is string
    && d.data.size() <= 900000
    && d.updatedBy == request.auth.uid
    && d.updatedAt == request.time;
}

match /fluxo_cw_profiles/{clientId} {
  allow read: if isMember();
  // Tirar da lista (active == false) só CEO (RCW-30); pôr de volta, todos.
  allow create, update: if isMember()
    && clientId.matches('^[A-Za-z0-9_-]{1,64}$')
    && validCwProfilePayload()
    && (request.resource.data.get('active', true) == true || isCeo());
  allow delete: if false;
}
```

Ordem de publicação: **regras antes do Hosting**. As regras novas aceitam a
gravação do app atual (sem `active` de topo) e a do app novo; o app novo
precisa delas para gravar o campo extra.

## 6. Edge cases e tratamento de erros

| Caso | Comportamento |
|---|---|
| Documento ilegível no banco | Ignorado (ficha ou semana); os outros aparecem |
| Semana sem ficha (cliente nunca acompanhado ou ficha ilegível) | Ignorada no painel |
| Cliente removido do Health Score | Continua no painel como "(cliente removido)"; ficha e histórico abrem normalmente. Ficha e semanas ficam no banco (ninguém apaga, Q-CW7) |
| Cliente do Health Score com id fora de `^[A-Za-z0-9_-]{1,64}$` | Não aparece na lista para acompanhar (a regra negaria a gravação). Hoje não acontece: os ids são numéricos (`hsId()`) |
| Objetivo desmarcado na ficha com números já gravados | Os números continuam aparecendo nas semanas e no mês em que existem |
| Semana futura | Pode marcar e preencher (planejamento); nunca tem atrasado |
| Mudança de mês no seletor | Troca o listener do intervalo; enquanto o servidor não responde, mostra o que já está no mapa, mas rotina e números ficam desabilitados com "Carregando a semana…" (RCW-12a) |
| App reaberto com cache de ontem | Mesma regra: mostra o cache, sem deixar marcar nem preencher até a resposta do servidor |
| Dois navegadores marcando itens diferentes da mesma semana ao mesmo tempo | Os dois ficam: a transação repete com a versão nova (§3.3) |
| Clique para marcar um item que outra pessoa já marcou | Continua marcado (grava o estado da caixa, não inverte) |
| Mesmo objetivo salvo por duas pessoas | A última gravação vence |
| Vírgula no investimento ("150,50") | O campo numérico do navegador em pt-BR aceita; texto que o navegador não entende (`validity.badInput`) → mensagem do campo (RCW-15) |
| Semana anterior ao começo do acompanhamento | Sem atrasados (RCW-13) |
| Clipboard indisponível | `hsCopyText` usa o recurso alternativo; se falhar, "Não foi possível copiar." |
| Sem conexão | **Semana**: não grava; mensagem da RCW-12b, caixa volta, modal fica aberto. **Ficha**: comportamento atual (gravação pendente e aviso na barra de sincronização) |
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
| CW08 | Leva 1.1, ficha: `staff` cria e edita com `active: true` e sem `active` de topo; `staff` traz de volta (update `active: true` numa ficha com `active: false`) | Permite |
| CW09 | Leva 1.1, ficha: `staff` cria ou edita com `active: false` | Nega; `ceo` com `active: false` em create e update: permite |
| CW10 | Leva 1.1, ficha: `active` não booleano (`'false'`, `0`, `null`) ou chave extra além de `active` | Nega, também para `ceo`; semanas continuam sem aceitar `active` de topo (chave extra) |

### 7.2 Ponta a ponta (Playwright, emuladores) — `tests/e2e/clientweek.spec.ts`

Usuários da fixture: `staff` (Vinicius) e `ceo` (Bruno). Um cliente do Health
Score semeado pelo REST do emulador. `test.use({ timezoneId: 'America/Sao_Paulo' })`
(o CI roda em UTC). Datas fixadas com `page.clock.setFixedTime(...)` **antes** do
`goto` (não `install()`, que congelaria os timers do Firebase). Antes de clicar
na rotina ou em "Preencher números", esperar o controle habilitar (RCW-12a).
Dados conferidos pelo REST do emulador.

| ID | Caso | Esperado |
|---|---|---|
| CWE01 | `staff` e `ceo` logados | Ambos veem "Semana do Cliente" logo depois dos itens da Social Media; título do topo "Semana do Cliente" |
| CWE02 | Relógio em 2026-12-09; abrir a página; setas e "Hoje" | Rótulo "Dezembro · Semana 2 · 07/12 a 11/12"; anterior → "Dezembro · Semana 1 · 30/11 a 04/12"; "Hoje" volta |
| CWE03 | Painel vazio; "＋ Acompanhar cliente", escolher o cliente, salvar com os 3 objetivos | Antes, `cw-empty` com o texto exato da RCW-08; depois, aviso "Ficha salva" e linha do cliente com "0/12"; documento em `fluxo_cw_profiles/<id>` com 3 objetivos `enabled`, `active` true e `updatedBy` = uid do `staff` |
| CWE04 | Ficha sem cliente; depois sem nenhum objetivo; depois digitar um desafio e clicar Cancelar | Mensagens exatas da RCW-20; o `confirm` tem o texto "Descartar as alterações da ficha?"; nada gravado |
| CWE05 | Abrir o cliente e marcar "Relatório elaborado" | Documento `fluxo_cw_weeks/2026-12-07_<id>` com `mon_report_prepared` em `checklistDone`; painel com "1/12" |
| CWE06 | Ficha com `startedAt` 2026-11-30, nada marcado. Relógio numa quarta (2026-12-09); depois num domingo (2026-12-13) | Na quarta: itens de segunda e terça com "atrasado", painel com 6; semana seguinte sem atrasado; semana de 2026-11-23 (antes do começo) sem atrasado. No domingo: 12 atrasados |
| CWE07 | Preencher Mensagens: resultado 40, investimento 100 e salvar; abrir de novo, mudar a observação e clicar Cancelar | Cartão com "Custo por mensagem" R$ 2,50; entrada gravada com `result` 40 e `investment` 100; aviso "Semana salva"; o `confirm` tem o texto "Descartar as alterações desta semana?" |
| CWE08 | `staff` abre "Preencher números"; `ceo`, em outra sessão, marca um item da mesma semana; `staff` salva Seguidores | Documento final tem o item marcado pelo `ceo` **e** os números do `staff`; depois de fechar o modal, a tela do `staff` mostra o item marcado, sem recarregar (RCW-28) |
| CWE09 | Investimento −5; depois resultado `2.5` (com ponto, que o `fill` aceita em campo numérico) | Mensagens exatas da RCW-15 com o prefixo do objetivo; nada gravado |
| CWE10 | Duas semanas de dezembro com Mensagens preenchidas (40/100 e 60/200); sub-aba Mês | Tabela de Mensagens com as duas linhas e total 100 mensagens, R$ 300,00, custo R$ 3,00; clicar na linha leva à semana |
| CWE11 | "Copiar para IA" com a semana anterior preenchida (permissão de clipboard concedida) | Texto contém a instrução, o nome do cliente, "Mensagens recebidas: 60 (semana anterior: 40)" e os itens marcados; aviso "Texto copiado. Cole na IA que preferir." |
| CWE12 | "Copiar para IA" numa semana vazia | Aviso "Preencha a semana antes de copiar."; nada copiado |
| CWE13 | Campos com `<img src=x onerror="window.__xss=1">`; melhor criativo `javascript:alert(1)`; depois melhor criativo `https://exemplo.com/criativo` | Texto literal; `window.__xss` indefinido; o `javascript:` não vira link; o `https://` vira link com `target="_blank"` e `rel="noopener noreferrer"` |
| CWE14 | Leva 1.1: `ceo` abre o cliente, clica "Excluir" e confirma; depois `staff` acompanha de novo pelo "(excluído)" | O `confirm` tem o texto exato da RCW-31; aviso "Cliente excluído da lista"; volta ao painel sem o cliente; documento com `active` de topo `false` e as semanas intactas; ao voltar, a ficha antiga aparece no modal e o documento fica com `active` de topo `true` |
| CWE17 | Leva 1.1: `staff` abre um cliente | Não existe `cw-exclude` na página; o modal da ficha não tem `cw-profile-stop` |
| CWE18 | Leva 1.1: `ceo` clica "Excluir" e **cancela** o `confirm` | Nada gravado; cliente continua aberto e no painel |
| CWE19 | Leva 1.1: ficha semeada com `active: false` só no JSON e sem `active` de topo (legado) | Aparece no painel (vale o de topo, ausente = `true`) |
| CWE15 | Dois clientes acompanhados (relógio em 2026-12-09): A com todos os itens de segunda e terça marcados, B sem nada; ficha de A só com Mensagens | Painel com B antes de A (mais atrasados primeiro); a sub-aba Ficha de A mostra só o objetivo Mensagens, em modo leitura, com "Editar ficha" |
| CWE16 | Página aberta e semana carregada; abrir "Preencher números", digitar resultado 10 em Mensagens; `context.setOffline(true)`; clicar Salvar | Mensagem "Sem conexão: não foi possível salvar. Tente de novo quando a internet voltar."; o modal continua aberto com o 10; as caixas da rotina ficam desabilitadas e `cw-week-loading` mostra "Sem conexão: a semana fica só para leitura."; depois de `setOffline(false)`, nada foi gravado no documento e a rotina volta a habilitar |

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
| Q-CW7 | Apagar semana ou ficha | Ninguém apaga do banco pelo app. Desde a Leva 1.1 (decisão do usuário, 2026-12-08), "Excluir" tira o cliente da lista, só CEO, e guarda o histórico |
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
- Mensagens exatas das RCW-08, RCW-12a, RCW-12b, RCW-15, RCW-16, RCW-20, RCW-26, RCW-27 e RCW-31. Nas mensagens, as aspas internas são `"` (U+0022), o "＋" é U+FF0B e o "…" é U+2026.
- Seletores `data-testid` (além dos da §4.7):

| `data-testid` | Elemento |
|---|---|
| `nav-clientweek` | Item da barra lateral |
| `cw-week-prev`, `cw-week-next`, `cw-week-today`, `cw-week-label` | Seletor de semana |
| `cw-week-loading` | "Carregando a semana…" ou, sem internet, "Sem conexão: a semana fica só para leitura." (presente só enquanto o intervalo não teve resposta do servidor) |
| `cw-add-client` | "＋ Acompanhar cliente" da barra de ferramentas |
| `cw-empty` | Mensagem de painel vazio |
| `cw-board` | Contêiner do painel |
| `cw-row` | Cada linha do painel, com `data-client-id`; dentro dela `cw-row-progress` (texto "n/12"), `cw-row-late` (quantidade; ausente quando zero), `cw-row-numbers` (bolinhas, cada uma com `data-goal-id` e `data-filled="true\|false"`) e `cw-row-summary` (presente quando o resumo foi enviado) |
| `cw-detail` | Contêiner do cliente aberto; `cw-back` ("← Todos os clientes"); `cw-exclude` ("Excluir", só CEO, Leva 1.1) |
| `cw-tab-week`, `cw-tab-month`, `cw-tab-profile` | Sub-abas |
| `cw-check` | Cada caixa da rotina (o próprio `<input type="checkbox">`), com `data-item-id`; o item atrasado tem `data-late="true"` na caixa e o texto "atrasado" no `<label>` que a contém |
| `cw-goal-card` | Cartão de objetivo na semana, com `data-goal-id`; custo em `cw-cost` |
| `cw-edit-numbers` | "Preencher números" |
| `cw-copy-ai` | "Copiar para IA" |
| `cw-month` | Contêiner do mês; tabelas `cw-month-table` (`data-goal-id`), linhas `cw-month-row` (`data-week-start`), total `cw-month-total` |
| `cw-profile-view`, `cw-edit-profile` | Ficha em modo leitura e o botão "Editar ficha" |
