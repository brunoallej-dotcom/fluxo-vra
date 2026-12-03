# Spec — Social Media (produção de conteúdo e aprovação)

- **Status**: aprovada para implementação da **Leva 1** (2026-12-03), com os
  padrões da §8 adotados pelo manager; Levas 2 e 3 estão só esboçadas (§2.3) e
  ganham requisitos detalhados nesta spec antes de começar.
- **Origem**: conversa com o usuário em 2026-12-03 (registrada no `NOTES.md`).
  É a "segunda aba" pedida junto com o Kanban Comercial (Q-K1).
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas SM0–SM10.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml), schemas `SocialPost*` e `SocialReview*` (v1.2.0).

## 1. Visão geral

**Problema.** A produção de posts da VRA (para clientes e, a partir de agora,
para a própria VRA) é combinada pelo WhatsApp. O que mais dói é o **prazo
estourando na produção**, por dois motivos que o usuário apontou:

1. **começar em cima da hora**, por falta de planejamento;
2. **esperar material ou resposta do cliente**, pedido tarde e sem cobrança.

A aprovação dos posts é feita pelos CEOs, também pelo WhatsApp, e se perde no
meio da conversa.

**Solução.** Duas abas novas, no espírito do Notion: **cada post é uma ficha
só**, vista de jeitos diferentes (quadro, calendário, fila de aprovação).
Mudou numa visão, mudou em todas.

| Aba | Para quem | O que tem (Leva 1) |
|---|---|---|
| **Social Media** | todo o time (usam mais: Luiza e Júlia) | sub-abas **Produção** (quadro) e **Calendário** (mês); ficha do post com prazos por etapa e pedido de material ao cliente |
| **Aprovação - Social Media** | **só CEOs** (Bruno e Júlia) | fila do que espera decisão, mais urgente no topo; **Aprovar** ou **Pedir ajuste** |

**Usuários e papéis.**

- Criam e produzem: principalmente **Luiza** (`staff`) e **Júlia** (`ceo`);
  qualquer membro ativo pode criar e editar posts.
- Aprovam: **qualquer um dos CEOs** (basta um). **A Júlia aprova os próprios
  posts** direto na ficha, sem passar pela fila.
- A aprovação é **garantida pelas regras do Firestore** (documento próprio,
  escrito só por CEO), não só pela interface (`AGENTS.md`, regra 3; risco
  "dado exclusivo de CEO" do `NOTES.md`).

**Limites aceitos pelo usuário.**

- **Arquivos ficam no Google Drive**; o post guarda só o link (plano gratuito,
  sem armazenamento de arquivos no Firebase).
- **Nada é publicado automaticamente** nas redes; o Fluxo organiza e a pessoa
  publica. Também não há envio de mensagem ao cliente: o Fluxo monta o texto e
  a pessoa cola no WhatsApp.
- O Fluxo **não manda notificação** para o celular; os CEOs veem a fila ao abrir
  o app (o contador no menu ajuda; aviso no Dashboard vem na Leva 2).

**Linguagem do domínio** (usar estes nomes na interface e no código):

| Termo na interface | Identificador | Significado |
|---|---|---|
| Post | `SocialPost` / `post` | Uma peça de conteúdo (reels, carrossel, stories…) |
| Marca | `brand` | De quem é o post: um cliente da VRA (do Health Score) ou a própria VRA |
| Etapa | `stage` | Onde o post está na produção |
| Prazo da etapa | `due` (derivado) | Até quando a etapa atual precisa terminar, calculado da data de publicação |
| Pedido de material | `material` | Algo que o cliente precisa mandar (fotos, informação, aprovação de preço…) |
| Decisão do CEO | `SocialReview` / `review` | Aprovação ou pedido de ajuste, registrada só por CEO |

## 2. Requisitos

### 2.1 Funcionais — Leva 1

**Navegação**

| ID | Requisito |
|---|---|
| RS-01 | Item **"Social Media"** na barra lateral, seção "Principal", logo **depois de "Kanban Comercial"** (`data-page="social"`). Visível para todo membro ativo. Título do topo: "Social Media". |
| RS-02 | Item **"Aprovação - Social Media"** logo depois de "Social Media" (`data-page="smapproval"`), **só para CEOs** (como a CEO View: oculto para `staff`; `showPage('smapproval')` de um `staff` cai no Dashboard). Mostra um **contador** com a quantidade de posts esperando decisão; sem contador quando é zero. |
| RS-03 | Na página Social Media, **sub-abas** "Produção" e "Calendário" (Produção é a padrão). A sub-aba escolhida vale até sair da sessão. Os filtros (marca, responsável, busca) valem para as duas sub-abas. |
| RS-04 | No celular, os dois itens aparecem no menu lateral; a barra inferior não muda. |

**Ficha do post**

| ID | Requisito |
|---|---|
| RS-05 | **Criar**: botão **"＋ Novo post"** na página (e no botão de ação do topo e no FAB do celular quando a página está aberta) abre a ficha vazia: etapa Roteiro, responsável = quem está logado, formato Reels, rede Instagram. Campos e limites na §4.1 e §4.5. |
| RS-06 | **Validar** ao salvar, com as mensagens exatas: sem título → **"Informe o título do post."**; sem marca → **"Escolha a marca."**; nenhuma rede → **"Escolha pelo menos uma rede."**; sem data de publicação → **"Informe a data de publicação."**; link que não começa com `http://` ou `https://` → **"O link do arquivo precisa começar com http:// ou https://."** Nada é gravado enquanto houver erro. |
| RS-07 | **Editar**: clicar no cartão (no quadro, no calendário ou na fila) abre a ficha preenchida. Salvar grava o documento inteiro do post. Fechar a ficha (Cancelar, Esc, clique fora) com alterações não salvas pergunta **"Descartar as alterações deste post?"**. |
| RS-08 | **Excluir**: botão "Excluir" na ficha de um post existente, com `confirm`: **"Excluir o post "<título>"? Não dá para desfazer."** Se quem exclui é CEO, a decisão ligada ao post também é apagada; se é `staff`, ela fica órfã e é ignorada (§3.4). |
| RS-09 | **Marca**: a lista mostra **"VRA"** primeiro e depois os clientes do Health Score (`fluxo_clients`) em ordem alfabética. Post de cliente que foi excluído do Health Score continua aparecendo como "(cliente removido)". |
| RS-10 | **Link do arquivo**: aparece como link clicável **só** se passar por `hsSafeUrl` (http/https), abrindo em nova aba com `rel="noopener noreferrer"`. |

**Produção (quadro)**

| ID | Requisito |
|---|---|
| RS-11 | Colunas fixas, nesta ordem: **Roteiro, Produção, Edição, Em aprovação, Aprovado, Agendado, Publicado** (ids e regra de cálculo na §4.2). Cabeçalho com nome e quantidade. Mesmo encaixe do Kanban Comercial: sem rolagem horizontal no computador (7 colunas a partir de 1440 px, 4 de 1024 a 1439 px, 2 de 769 a 1023 px); no celular desliza com o dedo. |
| RS-12 | **Cartão**: título, marca, formato e redes, data de publicação, avatar do responsável, e o **prazo da etapa atual** ("Roteiro até 13/12", "Edição até 18/12", "Publicar em 20/12"). Prazo **vencido** → vermelho + "atrasado"; vence **hoje ou amanhã** → amarelo. Em "Em aprovação" o cartão diz **"Esperando CEO"** no lugar do avatar. |
| RS-13 | Selo **"Ajustar"** no cartão quando um CEO pediu ajuste e o post ainda não foi reenviado (§4.3). |
| RS-14 | Selo **"Aguardando cliente"** quando há material pendente: mostra a quantidade e "há N dias" do pedido mais antigo; fica vermelho se algum material passou da data em que era necessário. |
| RS-15 | **Arrastar** entre colunas muda a etapa, com as transições da §4.3. Transição proibida volta o cartão ao lugar com aviso. `staff` arrastando para "Aprovado" → aviso **"Só um CEO aprova posts."** Para "Agendado" ou "Publicado" sem estar aprovado → aviso **"Esse post ainda não foi aprovado."** |
| RS-16 | **Ordem dentro da coluna**: data de publicação mais próxima primeiro. **Publicado** mostra só os posts publicados nos **últimos 14 dias** (os antigos continuam no Calendário). |
| RS-17 | **Filtros**: marca (Todas + VRA + clientes), responsável (Todos + pessoas ativas) e busca por texto (título e legenda, sem diferenciar maiúsculas nem acentos). |

**Prazos por etapa (o remédio para "começar em cima da hora")**

| ID | Requisito |
|---|---|
| RS-18 | Os prazos de cada etapa são **calculados sozinhos** a partir da data de publicação e do formato, contando **dias corridos** para trás, pela tabela da §4.4. Não são gravados: mudar a data ou o formato recalcula na hora. |
| RS-19 | A ficha mostra a **linha do tempo** do post: "Roteiro até", "Produção até", "Pronto para aprovar até", "Aprovação até" e "Publicação", marcando a etapa atual e as vencidas. |

**Pedido de material ao cliente (o remédio para "esperar o cliente")**

| ID | Requisito |
|---|---|
| RS-20 | Na ficha, seção **"Material do cliente"**: adicionar um item com **o que falta** (até 200 caracteres) e **até quando precisa** (data sugerida: 2 dias antes do prazo da Produção, editável). O pedido registra o dia em que foi criado. Até 20 itens por post. |
| RS-21 | Cada item pendente mostra **"Aguardando há N dias"** ("pedido hoje" quando N = 0) e um botão **"Recebido"**, que registra o dia do recebimento. Item recebido aparece riscado com a data; pode ser removido. Os materiais fazem parte da ficha e são gravados ao salvar; Enter no campo do material adiciona o item (não salva a ficha) e um item digitado e não adicionado entra ao salvar. |
| RS-22 | Botão **"Copiar cobrança"** na ficha: copia para a área de transferência um texto pronto para o WhatsApp com os materiais pendentes daquele post (modelo na §4.6) e avisa **"Cobrança copiada"**. Sem material pendente, o botão fica desabilitado. |
| RS-23 | Com uma marca de **cliente** escolhida no filtro, aparece o botão **"Copiar cobrança de <Cliente>"**, que junta numa mensagem só todos os materiais pendentes dos posts dessa marca. |

**Enviar para aprovação e decisão do CEO**

| ID | Requisito |
|---|---|
| RS-24 | Botão **"Enviar para aprovação"** na ficha, nas etapas Roteiro, Produção e Edição (arrastar para "Em aprovação" faz o mesmo). Exige **legenda ou link do arquivo** preenchido: **"Preencha a legenda ou o link do arquivo antes de enviar para aprovação."** Envia e avisa **"Enviado para aprovação"**. |
| RS-25 | **Fila** (aba Aprovação - Social Media): lista os posts em "Em aprovação", **o que publica primeiro no topo**. Cada item mostra marca, título, formato, redes, responsável, data de publicação, prazo da aprovação (vermelho se vencido), **legenda completa** (quebras de linha preservadas), roteiro (recolhível) e o link do arquivo. Fila vazia: "Nada esperando aprovação." |
| RS-26 | **Aprovar** (na fila ou na ficha): grava a decisão "aprovado" para a versão atual do post (§4.3) e avisa **"Post aprovado"**. O post vai para a coluna Aprovado. |
| RS-27 | **Pedir ajuste** (na fila ou na ficha): abre um campo de texto obrigatório (até 1 000 caracteres) — vazio → **"Escreva o que precisa ser ajustado."** Confirmado, grava a decisão "ajuste pedido" com o comentário, devolve o post para **Edição** com o selo "Ajustar" e avisa **"Ajuste pedido"**. |
| RS-28 | **CEO aprova direto**: na ficha de qualquer post em Roteiro, Produção, Edição ou Em aprovação, um CEO vê o botão **"Aprovar"** (é assim que a Júlia aprova os próprios posts sem passar pela fila); exige legenda ou link: **"Preencha a legenda ou o link do arquivo antes de aprovar."** Na ficha de post Em aprovação ou Aprovado, o CEO vê também **"Pedir ajuste"** (pode mudar de ideia depois de aprovar). Quem não é CEO nunca vê "Aprovar" nem "Pedir ajuste". |
| RS-29 | A ficha mostra a **última decisão**: "Aprovado por <nome> em <data>" ou "Ajuste pedido por <nome> em <data>: <comentário>". O histórico completo das decisões fica guardado (§4.3). |
| RS-30 | **Mexeu, aprova de novo**: alterar o **conteúdo** (título, legenda, roteiro, link, formato ou redes) de um post aprovado ou agendado pede confirmação — **"Este post já foi aprovado. Salvar a alteração envia para nova aprovação."** — e, confirmado, o post volta para "Em aprovação". Mudar só data, responsável ou materiais não tira a aprovação. Post publicado pode ser editado sem voltar à fila. |
| RS-31 | "Agendado" e "Publicado" só aceitam post aprovado. Ao entrar em Publicado, registra o dia (`publishedAt`); ao sair, limpa. |

**Calendário**

| ID | Requisito |
|---|---|
| RS-32 | Grade do mês (mesma convenção de primeiro dia da semana da Agenda Mensal), com setas de mês anterior/seguinte e "Hoje". Cada dia lista os posts com publicação nele (cor da etapa, título curto); clicar abre a ficha. Respeita os filtros. |
| RS-33 | Clicar numa área vazia de um dia abre a ficha de **novo post com aquela data** (planejamento do mês). No computador, cada dia tem também um botão "+" com nome acessível ("Novo post em <d> de <mês>"); no celular ele some e vale o toque no dia. |
| RS-34 | **Buracos**: cada semana mostra quantos posts tem; semana de hoje em diante **sem nenhum post** (com os filtros atuais) ganha o aviso **"Semana sem posts"**. |

**Tempo real e sessão**

| ID | Requisito |
|---|---|
| RS-35 | Posts e decisões criados ou alterados por outra pessoa aparecem sem recarregar (quadro, calendário, fila e contador). Nada é redesenhado com a ficha aberta ou no meio de um arrasto; atualiza ao fechar. |
| RS-36 | **Conflito de exclusão**: salvar ou decidir sobre um post que outra pessoa excluiu → **"Esse post foi excluído por outra pessoa."**, a ficha fecha e nada é gravado. |
| RS-37 | Só lê e grava com sessão válida. Ao sair: para de ouvir o banco, zera listas, filtros e sub-aba, e apaga os caches locais (`fluxo_sm_posts`, `fluxo_sm_reviews`, já cobertos pela limpeza das chaves `fluxo_*`). |

### 2.2 Não funcionais

| ID | Requisito |
|---|---|
| RNS-01 | **Segurança de texto**: todo texto vindo de dados passa por `escHtml`; legenda e roteiro com `white-space: pre-wrap`, nunca como HTML; links só por `hsSafeUrl`; nenhum `onclick` montado com dado — cartões e itens levam só `data-post-id` (UUID) e o handler busca pelo id. |
| RNS-02 | **Autorização nas regras**: só CEO grava decisões (`fluxo_sm_reviews`). A interface esconde os botões, mas a garantia é a regra (§5.2). |
| RNS-03 | **Sem dependências novas**: reaproveitar Sortable 1.15.2, `fbWrite`, `syncTrack`, `parseStored`, `escHtml`, `hsSafeUrl`, `hsCopyText`, `hsToday`, `hsDaysBetween`, `hsFmtDate`, `toast`, `avatarHtml`, `segHtml`, `activePeople`, `meId`, `iAmCeo`, e o encaixe de colunas do Kanban Comercial. Nenhum script ou CDN novo. |
| RNS-04 | **Visual**: tokens da identidade VRA nos dois temas; sem cor fixa nova. Mesmo padrão de cabeçalho, barra de ferramentas, modal e cartões do Kanban Comercial. |
| RNS-05 | **Edição mínima** no `public/index.html` (pontos da §3.2). Identificadores em inglês com prefixo `sm`; interface em pt-BR. |
| RNS-06 | **LGPD**: só os campos da §4. Aviso abaixo do roteiro: "Não registre dados pessoais sensíveis de clientes ou do público." Nada de dado de post em `console.*` (só `e.code`/`e.name`). Excluir apaga de verdade. |
| RNS-07 | **Desempenho**: quadro e calendário com 300 posts sem travar (uma montagem de `innerHTML` por render). |

### 2.3 Levas seguintes (esboço — detalhar aqui antes de começar)

| Leva | O que entra | Notas para a spec |
|---|---|---|
| **2** | Sub-aba **"Hoje"** (o que **começar**, o que **entregar** e o que **cobrar** hoje, por pessoa), **aviso no Dashboard** ("3 posts esperando você", "1 atrasado"), **comentários** dentro do post | Comentários em coleção própria (um documento por comentário), para duas pessoas comentando ao mesmo tempo não se sobrescreverem |
| **2** | Sub-aba **"Clientes"**: perfil da marca (tom de voz, cores, links), **meta de posts por mês** ("faltam 5") e pendências do cliente | Perfil em `fluxo_sm_brands/{brandId}`, sem mexer nos documentos do Health Score |
| **3** | Sub-aba **"Ideias"**: captura em 5 segundos (só o título), sem data; "virar post" com um clique | Ideia = post na etapa `idea`, sem data (mesma coleção) |

Também fora da Leva 1: métricas (alcance, curtidas), editor livre de blocos,
checklist por post, arrastar post entre dias no calendário, publicação
automática, acesso de clientes, prazos em dias úteis.

## 3. Design técnico

### 3.1 Armazenamento

Duas coleções novas, um documento por item, no envelope de sempre
(`StoredDocument`: `{ data, updatedBy, updatedAt }`):

| Coleção | Conteúdo (`data`) | Quem grava |
|---|---|---|
| `fluxo_sm_posts/{postId}` | `SocialPost` (§4.1) | qualquer membro ativo |
| `fluxo_sm_reviews/{postId}` | `SocialReview` (§4.3) — a decisão do CEO sobre aquele post, com histórico | **só CEO ativo** |

- `postId` = `crypto.randomUUID()`; `post.id` = id do documento; a decisão usa
  **o mesmo id** do post (uma decisão por post, com histórico dentro).
- Por que a decisão é um documento separado: o conteúdo de `data` é texto
  opaco para as regras, então a única forma de a regra garantir "só CEO
  aprova" é dar à decisão um documento que só CEO grava (decisão já registrada
  no `NOTES.md`: "dado novo exclusivo de CEO exige documento próprio com regra
  por `role`").
- Por que um documento por post (e não um documento único): pessoas diferentes
  editando posts diferentes não se sobrescrevem; sem limite de 1 MiB; mesmo
  padrão de `fluxo_clients` e `fluxo_deals`.
- **Mesmo post editado por duas pessoas ao mesmo tempo**: a última gravação
  vence (aceito; a ficha é montada a partir do estado mais recente da lista, não
  de uma cópia antiga, para reduzir a janela).

### 3.2 Pontos de mudança no `public/index.html`

| Onde | O que muda |
|---|---|
| Barra lateral, seção "Principal" | Itens `data-page="social"` (`data-testid="nav-social"`) e `data-page="smapproval"` (`data-testid="nav-sm-approval"`, com o contador `data-testid="sm-approval-badge"`) **depois** do `comercial` |
| Páginas | `#page-social` (cabeçalho, sub-abas, filtros, `#smBoard` e `#smCalendar`) e `#page-smapproval` (fila `#smQueue`) |
| Modais | `#smPostModal` (ficha) e `#smChangesModal` (comentário do pedido de ajuste), restaurados no logout pelo `sessionTemplates` |
| Estado global | `posts`, `smReviews` (mapa por `postId`), `smTab`, filtros, `smEditingId`, `smDragging`, mês do calendário |
| `applyIdentity` | esconde `smapproval` para quem não é CEO (como a CEO View) |
| `showPage` / `renderCurrentPage` | títulos e renders das duas páginas; `smapproval` de quem não é CEO cai no Dashboard |
| `updateTopbarAction` | página `social` → "＋ Novo post"; página `smapproval` → sem botão de criar (e sem FAB) |
| `renderPeopleUI` | filtro de responsável e select de responsável da ficha |
| `startSessionUi` / `stopSession` | carregar e zerar caches e estado |
| `syncFromFirebase` | dois listeners (`fluxo_sm_posts` e `fluxo_sm_reviews`), no padrão do de `fluxo_deals` |
| CSS | prefixo `.sm-`; reaproveita o encaixe de colunas do Kanban Comercial |

### 3.3 Leitura e escrita

- **Listeners**: `onSnapshot(collection(db, 'fluxo_sm_posts'))` e
  `onSnapshot(collection(db, 'fluxo_sm_reviews'))`, empurrados em
  `syncUnsubscribers`, no padrão do listener de `fluxo_deals` (`parseStored`
  com leitor tolerante, documento cujo `data.id`/`postId` difere do id é
  descartado, não apaga o local por snapshot vazio do cache, só redesenha e
  regrava cache quando a lista mudou).
- **Leitores tolerantes**: `isSocialPostData` (objeto com `id`, `title` e
  `brand` textos não vazios, `stage` válido) e `isSocialReviewData` (objeto com
  `postId` e `status` válidos e `revision` inteiro); campos ausentes ganham os
  padrões da §4.
- **Escrita**: `saveSocialPost(post)` → cache + `fbWrite(['fluxo_sm_posts', post.id], post)`;
  `saveSocialReview(review)` → `fbWrite(['fluxo_sm_reviews', review.postId], review)`;
  exclusão com `syncTrack(deleteDoc(...))`. Sempre o documento inteiro.
- **Aprovar** grava a decisão e, se o post não está em `review`, também o post
  (etapa `review`, `needsChanges: false`). **Pedir ajuste** grava a decisão e o
  post (etapa `editing`, `needsChanges: true`). Se a gravação da decisão falhar
  com `permission-denied`, o fluxo normal de acesso negado já trata.
- **Ordem de publicação em produção**: **regras primeiro, depois o app** (igual
  ao Kanban Comercial): as regras novas só acrescentam coleções; o app novo sem
  elas recebe `permission-denied` nos listeners novos.

### 3.4 Threat model rápido (STRIDE)

| Ameaça | Cenário | Mitigação |
|---|---|---|
| **S**poofing | Alguém sem conta lê posts ou se passa por CEO | Regras: `isMember()` em tudo; decisão exige `role == 'ceo'` no perfil, que o cliente nunca grava |
| **T**ampering | `staff` forja uma aprovação | Decisões só em `fluxo_sm_reviews`, que a regra deixa gravar só CEO; testes SM05–SM08. Um `staff` pode mudar a etapa no documento do post, mas a coluna "Aprovado" só aparece com decisão de CEO válida para a versão atual (§4.2) |
| **T**ampering | Post aprovado é alterado depois | `revision` sobe a cada mudança de conteúdo; aprovação vale só para a `revision` aprovada (RS-30) |
| **T**ampering | XSS armazenado pela legenda, título, roteiro ou link | `escHtml` em tudo, legenda como texto, `hsSafeUrl` nos links, nenhum handler com dado; E2E SE14 |
| **R**epudiation | "Quem aprovou isso?" | Histórico de decisões no documento da decisão, com pessoa e data; `updatedBy` = uid garantido pelas regras |
| **I**nformation disclosure | Conteúdo de cliente exposto | Leitura só para membros ativos; minimização; nada em logs |
| **D**enial of service | Documento gigante | Limite de 900 000 caracteres nas regras; `maxlength` nos campos; até 20 materiais e 50 decisões no histórico |
| **E**levation of privilege | `staff` acessa a aba de aprovação | A aba é escondida, e mesmo que alguém a abra à força, a regra recusa a gravação da decisão |

Decisão órfã (post excluído por `staff`): a regra não deixa `staff` apagar
decisões; o documento fica e é ignorado (não há post com aquele id). Aceito.

## 4. Modelo de dados

### 4.1 `SocialPost` (conteúdo de `fluxo_sm_posts/{postId}`)

O app **sempre grava todos os campos** (texto vazio `""`, data vazia `null`).

| Campo | Tipo | Regra | Padrão na leitura |
|---|---|---|---|
| `id` | string | = `postId`; `^[A-Za-z0-9_-]{1,64}$` (UUID) | — (obrigatório) |
| `title` | string | 1–120, sem espaços nas pontas | — (obrigatório) |
| `brand` | string | `"vra"` ou `String(client.id)` de `fluxo_clients` | — (obrigatório) |
| `networks` | string[] | 1+ itens de `SM_NETWORKS` (§4.5), sem repetição | `["instagram"]` |
| `format` | enum | `SM_FORMATS` (§4.4) | `"other"` |
| `publishDate` | DateString \| null | obrigatória na Leva 1 | `null` |
| `publishTime` | TimeString | `HH:MM` ou `""` | `""` |
| `owner` | string | `personId` | `""` |
| `stage` | enum | `script`, `production`, `editing`, `review`, `scheduled`, `published` (`idea` só na Leva 3) | — (obrigatório) |
| `revision` | integer | ≥ 1; sobe 1 a cada mudança de conteúdo (RS-30), exceto em post Publicado; a mudança é medida contra a ficha como estava ao abrir | `1` |
| `needsChanges` | boolean | `true` depois de "Pedir ajuste", `false` ao reenviar ou aprovar | `false` |
| `script` | string | 0–5 000 (roteiro / briefing) | `""` |
| `caption` | string | 0–2 200 (limite de legenda do Instagram) | `""` |
| `fileUrl` | string | 0–500; vazio ou `http(s)://` | `""` |
| `materials` | `SocialMaterial[]` | até 20 (§4.1.1) | `[]` |
| `createdAt` | DateString | dia da criação | `null` |
| `createdBy` | string | `personId` de quem criou | `""` |
| `stageChangedAt` | DateString | dia da última mudança de etapa | `createdAt` |
| `publishedAt` | DateString \| null | dia em que entrou em `published` | `null` |

#### 4.1.1 `SocialMaterial`

| Campo | Tipo | Regra |
|---|---|---|
| `id` | string | `crypto.randomUUID()` |
| `what` | string | 1–200 (o que falta) |
| `neededBy` | DateString \| null | até quando precisa |
| `requestedAt` | DateString | dia do pedido |
| `receivedAt` | DateString \| null | dia em que chegou; `null` = pendente |

### 4.2 Colunas do quadro (derivadas)

A coluna **não é só** `post.stage`: "Aprovado" depende da decisão do CEO.

```
coluna(post, review):
  se post.stage ∈ {script, production, editing, scheduled, published}: post.stage
  se post.stage = review:
      review existe, review.status = approved e review.revision = post.revision → approved
      senão → review
```

| Ordem | Coluna | `id` | Cor do cartão no calendário |
|---|---|---|---|
| 1 | Roteiro | `script` | neutra |
| 2 | Produção | `production` | neutra |
| 3 | Edição | `editing` | neutra |
| 4 | Em aprovação | `review` | `--medium` |
| 5 | Aprovado | `approved` | `--calm` |
| 6 | Agendado | `scheduled` | `--calm` |
| 7 | Publicado | `published` | `--text3` |

### 4.3 `SocialReview` (conteúdo de `fluxo_sm_reviews/{postId}`) e transições

| Campo | Tipo | Regra |
|---|---|---|
| `postId` | string | = id do documento = id do post |
| `status` | enum | `approved` ou `changes_requested` (última decisão) |
| `revision` | integer | `revision` do post no momento da decisão |
| `decidedBy` | string | `personId` do CEO |
| `decidedAt` | DateString | dia da decisão |
| `comment` | string | 0–1 000; obrigatório (1+) em `changes_requested` |
| `history` | array | decisões anteriores `{status, revision, decidedBy, decidedAt, comment}`, mais recente primeiro, até 50 |

**Transições** (arrastar ou botões):

| De | Para | Quem | Efeito |
|---|---|---|---|
| Roteiro / Produção / Edição | Roteiro / Produção / Edição | qualquer membro | só muda `stage` |
| Roteiro / Produção / Edição | Em aprovação | qualquer membro | "Enviar para aprovação": exige legenda ou link; `stage = review`, `needsChanges = false` |
| Em aprovação | Roteiro / Produção / Edição | qualquer membro | retira da fila |
| Roteiro / Produção / Edição / Em aprovação | Aprovado | **só CEO** | grava decisão `approved` com a `revision` atual; `stage = review`, `needsChanges = false` |
| Em aprovação / Aprovado | Edição (com ajuste) | **só CEO** | grava decisão `changes_requested` com comentário; `stage = editing`, `needsChanges = true` |
| Aprovado | Agendado / Publicado | qualquer membro | só se a coluna atual é Aprovado ou Agendado |
| Agendado / Publicado | Aprovado / Agendado | qualquer membro | volta (limpa `publishedAt` ao sair de Publicado) |
| Aprovado / Agendado | Roteiro / Produção / Edição | qualquer membro | volta à produção (a aprovação daquela `revision` continua no histórico) |

Mudança de etapa grava `stageChangedAt` = hoje. Se o mesmo conteúdo já
aprovado volta para "Em aprovação" sem ter mudado (`revision` igual), ele
aparece direto em Aprovado — é o mesmo conteúdo que o CEO aprovou.

### 4.4 Formatos e prazos (`SM_FORMATS`, `SM_LEAD_DAYS`)

Dias **corridos** antes da data de publicação (D). "Aprovação até" = pronto
para aprovar + 1 dia, sem passar de D.

| `id` | Rótulo | Roteiro até | Produção até | Pronto para aprovar até | Aprovação até |
|---|---|---|---|---|---|
| `reels` | Reels | D−7 | D−5 | D−2 | D−1 |
| `video` | Vídeo longo | D−10 | D−7 | D−3 | D−2 |
| `carousel` | Carrossel | D−6 | D−3 | D−2 | D−1 |
| `feed` | Post (imagem) | D−5 | D−3 | D−2 | D−1 |
| `stories` | Stories | D−3 | D−2 | D−1 | D |
| `other` | Outro | D−5 | D−3 | D−2 | D−1 |

**Prazo da etapa atual** (cartão, RS-12): Roteiro → "Roteiro até"; Produção →
"Produção até"; Edição → "Pronto para aprovar até"; Em aprovação →
"Aprovação até"; Aprovado/Agendado → D ("Publicar em"); Publicado → sem prazo.
Vencido = hoje depois do prazo; atenção = prazo hoje ou amanhã.

### 4.5 Redes (`SM_NETWORKS`)

`instagram` Instagram · `tiktok` TikTok · `linkedin` LinkedIn ·
`facebook` Facebook · `youtube` YouTube · `other` Outra. Na ficha, caixas de
marcar (uma ou mais).

### 4.6 Modelo do texto de cobrança (RS-22, RS-23)

```
Olá! Tudo bem? Para seguirmos com os conteúdos de <Marca>, precisamos de:
• <o que falta> — até <dd/mm> (post "<título>", publicação em <dd/mm>)
• <o que falta> (post "<título>", publicação em <dd/mm>)
Obrigado!
```

Sem `neededBy`, a linha não tem "— até". Itens em ordem de `neededBy`
(sem data por último). Texto puro, sem HTML.

### 4.7 Ficha do post: campos e seletores

| Rótulo | Campo | Controle | `data-testid` |
|---|---|---|---|
| Título * | `title` | `input` texto, `maxlength="120"` | `sm-title` |
| Marca * | `brand` | `select` (VRA + clientes) | `sm-brand` |
| Redes * | `networks` | caixas de marcar dentro de um contêiner | `sm-networks` (contêiner); cada caixa com `value` = id da rede |
| Formato | `format` | `select` | `sm-format` |
| Data de publicação * | `publishDate` | `input type="date"` | `sm-publish-date` |
| Horário | `publishTime` | `input type="time"` | `sm-publish-time` |
| Responsável | `owner` | `select` (pessoas ativas; dono inativo como opção extra "(inativo)") | `sm-owner` |
| Etapa | `stage` | `select` só com Roteiro, Produção e Edição (as demais mudam pelos botões) | `sm-stage` |
| Roteiro / briefing | `script` | `textarea maxlength="5000"` + aviso LGPD | `sm-script` |
| Legenda | `caption` | `textarea maxlength="2200"` com contador | `sm-caption` |
| Link do arquivo (Drive) | `fileUrl` | `input type="url" maxlength="500"` | `sm-file-url` |
| Material: o que falta | — | `input` texto `maxlength="200"` | `sm-material-what` |
| Material: até quando | — | `input type="date"` | `sm-material-date` |
| Adicionar material | — | botão | `sm-material-add` |
| Item de material | — | linha com `data-material-id`; botões "Recebido" (`sm-material-received`) e remover (`sm-material-remove`) | `sm-material` |

Botões da ficha: "Salvar" (`sm-save`), "Cancelar", "Excluir" (`sm-delete`,
só ao editar), "Enviar para aprovação" (`sm-send-review`), "Copiar cobrança"
(`sm-copy-request`), e só para CEO "Aprovar" (`sm-approve`) e "Pedir ajuste"
(`sm-request-changes`). Mensagem de validação em `sm-error`; última decisão em
`sm-review-status`; linha do tempo em `sm-timeline`.

## 5. Contratos

### 5.1 Documentos no Firestore

`contracts/openapi.v1.yaml` vai de 1.1.0 para **1.2.0** (só aditivo):
`SocialPostDocument` (`fluxo_sm_posts/{postId}`), `SocialPost`,
`SocialMaterial`, `SocialStage`, `SocialFormat`, `SocialNetwork`,
`SocialReviewDocument` (`fluxo_sm_reviews/{postId}`), `SocialReview`,
`SocialReviewDecision`.

### 5.2 Regras do Firestore (Onda SM1)

Acrescentar `isCeo()` junto das funções e os dois blocos antes do bloco final:

```
// CEO = membro ativo com role == 'ceo' no próprio perfil (que o cliente nunca grava).
function isCeo() {
  return isMember() && get(profilePath()).data.role == 'ceo';
}

// Social Media — docs/specs/social-media.md §3.1
// Posts: todo membro ativo lê, cria, edita e exclui.
match /fluxo_sm_posts/{postId} {
  allow read: if isMember();
  allow create, update: if isMember()
    && postId.matches('^[A-Za-z0-9_-]{1,64}$')
    && validPayload();
  allow delete: if isMember();
}

// Decisões de aprovação: todo membro lê (para ver o comentário do ajuste);
// só CEO ativo grava ou apaga (RNS-02).
match /fluxo_sm_reviews/{postId} {
  allow read: if isMember();
  allow create, update: if isCeo()
    && postId.matches('^[A-Za-z0-9_-]{1,64}$')
    && validPayload();
  allow delete: if isCeo();
}
```

## 6. Edge cases e tratamento de erros

| Caso | Comportamento |
|---|---|
| Documento ilegível no banco | Ignorado (post ou decisão); os outros aparecem |
| Decisão sem post (órfã) | Ignorada |
| Post de cliente removido do Health Score | Continua; marca mostra "(cliente removido)"; filtro por marca não lista o removido |
| Responsável inativo | Cartão continua; ficha mostra a pessoa como opção extra "(inativo)" |
| Data de publicação já passada ao criar | Permitido; prazos aparecem vencidos (sinal de começo tardio) |
| Data muda para mais cedo | Prazos recalculam na hora e podem ficar vencidos |
| Dois CEOs decidem ao mesmo tempo | Última gravação vence; o histórico guarda a anterior se a segunda gravação partiu do estado já atualizado |
| `staff` força a abertura da aba de aprovação | Cai no Dashboard; se gravasse, a regra recusaria |
| Clipboard indisponível | `hsCopyText` usa o recurso alternativo; se falhar, aviso "Não foi possível copiar." |
| Sem conexão | Gravação pendente e aviso na barra de sincronização (comportamento atual) |
| `permission-denied` (perfil desativado no meio da sessão) | Fluxo atual: `verifyAccessAfterDenied` |
| Busca com acento | `normalize('NFD')` sem diacríticos, minúsculas |

## 7. Plano de testes

### 7.1 Regras (Firestore Emulator) — `tests/rules/`

| ID | Caso | Esperado |
|---|---|---|
| SM01 | Anônimo, logado sem perfil e inativo: get, list, create (payload válido), update e delete em `fluxo_sm_posts` e `fluxo_sm_reviews` | Nega tudo |
| SM02 | `ceo` e `staff`: get, list, create, update e delete de post com payload válido | Permite |
| SM03 | Post com payload inválido (sem `updatedBy`, `updatedBy` de outro uid, `updatedAt` ≠ `request.time`, chave extra, `data` não texto, `data` de 900 001 caracteres), em create e update | Nega |
| SM04 | Id com espaço, ponto ou 65 caracteres, e subcoleção, em posts e decisões; id de 64 caracteres com `_` e `-` | Nega os inválidos; permite o do limite (CEO, em ambos) |
| SM05 | `staff` cria, atualiza e apaga decisão (payload válido) | Nega |
| SM06 | `ceo` e `ceo2`: create, update e delete de decisão com payload válido | Permite |
| SM07 | `ceo` grava decisão com payload inválido (os casos do SM03) | Nega |
| SM08 | CEO desativado (`active: false`) grava decisão | Nega |
| SM09 | `staff` lê e lista decisões | Permite |
| SM10 | Suíte inteira (R01–R13, X01–X17, K01–K07) continua verde | Verde |

### 7.2 Ponta a ponta (Playwright, emuladores) — `tests/e2e/social.spec.ts`

Usuários da fixture: `staff` (Vinicius) faz o papel de quem produz; `ceo`
(Bruno) e `ceo2` (Júlia) aprovam. Dados conferidos pelo REST do emulador.

| ID | Caso | Esperado |
|---|---|---|
| SE01 | `staff` e `ceo` logados | Ambos veem "Social Media" logo depois de "Kanban Comercial"; só o `ceo` vê "Aprovação - Social Media" |
| SE02 | `staff` cria post (título, marca VRA, Instagram, Reels, publicação em D = hoje + 10) | Cartão em Roteiro com "Roteiro até <D−7>"; documento com `revision` 1, `stage` `script`, `updatedBy` = uid do `staff` |
| SE03 | Salvar sem título e depois sem rede | Mensagens exatas da RS-06; nenhum documento novo |
| SE04 | Arrastar de Roteiro para Produção | Gravado `stage` `production` e `stageChangedAt` = hoje |
| SE05 | Adicionar material com data; depois marcar "Recebido" | Cartão com "Aguardando cliente" (1); depois o selo some e o item fica com `receivedAt` = hoje |
| SE06 | "Copiar cobrança" (permissão de clipboard concedida ao contexto) | Texto copiado contém a marca, o material e a data no modelo da §4.6; aviso "Cobrança copiada" |
| SE07 | `staff` envia para aprovação; `ceo` em outra sessão | Fila do `ceo` mostra o post e o contador 1, sem recarregar |
| SE08 | `ceo` pede ajuste com comentário | Post em Edição com selo "Ajustar"; o `staff` vê o comentário na ficha; decisão gravada com `status` `changes_requested` e `updatedBy` = uid do `ceo` |
| SE09 | `staff` reenvia e `ceo` aprova | Coluna Aprovado; decisão `approved` com a `revision` atual; contador zera |
| SE10 | `staff` altera a legenda do post aprovado e confirma o aviso | Post volta para Em aprovação com `revision` + 1 e reaparece na fila |
| SE11 | `staff` arrasta para Aprovado | Aviso "Só um CEO aprova posts."; nada gravado; botões "Aprovar"/"Pedir ajuste" ausentes para o `staff` |
| SE12 | `ceo2` (Júlia) cria post e clica "Aprovar" na ficha | Aprovado sem passar pela fila; decisão com `decidedBy` = `Julia` |
| SE13 | Calendário: post aparece no dia da publicação; clicar num dia vazio | Ficha de novo post com aquela data |
| SE14 | Título e legenda com `<img src=x onerror="window.__xss=1">`; link `javascript:alert(1)` | Texto literal; `window.__xss` indefinido; o link é recusado com a mensagem da RS-06 |
| SE15 | Arrastar para Agendado um post não aprovado | Aviso "Esse post ainda não foi aprovado."; nada gravado |

Os E2E de login (E01–E09) e do Kanban Comercial (KE01–KE10) continuam verdes.

### 7.3 Manual (antes de publicar)

Prints com dados fictícios (claro/escuro; 1920, 1440, 1366 e 390 px) do
quadro, do calendário, da ficha e da fila; conferir o fluxo completo com uma
pessoa da equipe (Luiza ou Júlia) se possível.

## 8. Questões em aberto e padrões adotados

| ID | Questão | Padrão adotado (até o usuário dizer outra coisa) |
|---|---|---|
| Q-SM1 | Posição no menu | "Principal", logo depois de "Kanban Comercial" |
| Q-SM2 | Os prazos da §4.4 servem para a equipe? | Tabela da §4.4 — **validar com Luiza e Júlia**; mudar os números é barato |
| Q-SM3 | Dias corridos ou úteis? | Corridos (úteis ficam para depois) |
| Q-SM4 | Marcas = clientes do Health Score + VRA? E cliente de social media que não está no Health Score? | Sim; cliente novo é cadastrado no Health Score. Se isso não servir, a Leva 2 cria marcas próprias |
| Q-SM5 | Equipe pode excluir posts, inclusive aprovados? | Sim (igual a tarefas e oportunidades) |
| Q-SM6 | Nome da aba | "Social Media" e "Aprovação - Social Media" |
| Q-SM7 | Publicado mostra quanto tempo? | 14 dias; o resto fica no Calendário |

## 9. Interfaces congeladas

Combinados que as ondas paralelas (SM1 regras, SM2/SM3/SM4 tela, SM5 E2E) usam sem
conversar entre si. Mudar exige atualizar esta seção **antes**, pelo manager.

- Coleções `fluxo_sm_posts/{postId}` e `fluxo_sm_reviews/{postId}`, envelope
  `StoredDocument`, `SocialPost` (§4.1) e `SocialReview` (§4.3); ids de etapa,
  coluna, formato e rede (§4.2, §4.4, §4.5).
- Páginas `#page-social` / `data-page="social"` (título "Social Media") e
  `#page-smapproval` / `data-page="smapproval"` (título "Aprovação - Social Media").
- Mensagens exatas das RS-06, RS-08, RS-15, RS-22, RS-24, RS-26, RS-27, RS-28,
  RS-30, RS-36 e da fila vazia (RS-25).
- Seletores `data-testid` (além dos da ficha na §4.7):

| `data-testid` | Elemento |
|---|---|
| `nav-social`, `nav-sm-approval` | Itens da barra lateral |
| `sm-approval-badge` | Contador no item da aprovação (ausente ou vazio quando zero) |
| `sm-tab-production`, `sm-tab-calendar` | Botões das sub-abas |
| `sm-new` | "＋ Novo post" da barra de ferramentas |
| `sm-filter-brand`, `sm-filter-owner`, `sm-search` | Filtros |
| `sm-copy-brand-request` | "Copiar cobrança de <Cliente>" |
| `sm-board` | Contêiner das colunas |
| `sm-col-<coluna>` | Corpo de cada coluna, ex.: `sm-col-script`; também `data-column="<coluna>"` |
| `sm-card` | Cada cartão; com `data-post-id`; selos `sm-badge-changes` ("Ajustar") e `sm-badge-waiting` ("Aguardando cliente") dentro dele; prazo em `sm-due` (com classe `late` quando vencido) |
| `sm-calendar` | Contêiner do calendário; `sm-cal-prev`, `sm-cal-next`, `sm-cal-today` |
| `sm-cal-day` | Cada dia, com `data-date="AAAA-MM-DD"`; posts dentro com `data-testid="sm-cal-post"` e `data-post-id` |
| `sm-cal-week-empty` | Aviso "Semana sem posts" |
| `sm-modal` | O `.modal-overlay` da ficha |
| `sm-queue` | Contêiner da fila; itens `sm-queue-item` com `data-post-id`; botões `sm-queue-approve` e `sm-queue-changes` |
| `sm-changes-modal`, `sm-changes-comment`, `sm-changes-confirm`, `sm-changes-error` | Pedido de ajuste |
