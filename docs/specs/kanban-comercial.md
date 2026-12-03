# Spec — Kanban Comercial (funil de vendas)

- **Status**: aprovada para implementação (2026-12-03), com os padrões da §8
  adotados pelo manager sob delegação do usuário; o usuário pode revê-los.
- **Pedido do usuário (2026-12-03)**: "criar duas novas abas, uma é um kanban
  comercial; ele deve ficar abaixo da Agenda Mensal". A segunda aba ainda não
  foi descrita (Q-K1).
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas K0–K5.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml), schemas `Deal` e `DealDocument` (v1.1.0).

## 1. Visão geral

**Problema.** Hoje o Fluxo acompanha tarefas, agenda e a saúde dos clientes que
já fecharam, mas não tem onde acompanhar as **vendas em andamento**: quem é o
contato, em que fase está, quanto vale e qual o próximo passo. Isso fica na
cabeça das pessoas ou espalhado em conversas.

**Solução.** Uma aba nova, **Kanban Comercial**, com um quadro de colunas em
que cada cartão é uma **oportunidade** (um possível cliente). O cartão anda da
esquerda para a direita conforme a venda avança, até **Ganho** ou **Perdido**.
É o mesmo jeito de usar do Kanban de tarefas que o time já conhece.

**Usuários.** Os 4 membros ativos (2 CEOs e 2 da equipe). Todos veem e editam
todas as oportunidades — o mesmo modelo de Tarefas e Health Score (§8, Q-K2).

**Linguagem do domínio** (usar estes nomes na interface e no código):

| Termo na interface | Identificador | Significado |
|---|---|---|
| Oportunidade | `Deal` / `deal` | Um possível cliente sendo trabalhado |
| Etapa | `stage` | Coluna do quadro em que a oportunidade está |
| Responsável | `owner` | `personId` de quem cuida da oportunidade |
| Próximo passo | `nextStep`, `nextStepDate` | O que fazer em seguida e quando |
| Ganho / Perdido | `won` / `lost` | Etapas finais (oportunidade fechada) |

**Fora do escopo desta versão** (candidatos a evolução, §8):

- transformar uma oportunidade ganha em cliente do Health Score (proposta K6);
- gráficos de funil, taxa de conversão por período, relatórios em PDF;
- ordenar cartões à mão dentro da coluna;
- histórico de mudanças (fica só a última gravação: `updatedBy`/`updatedAt`);
- importar planilha, integrar com WhatsApp, e-mail ou agenda;
- aviso automático de próximo passo atrasado.

## 2. Requisitos

### 2.1 Funcionais

| ID | Requisito |
|---|---|
| RC-01 | **Navegação.** Item **"Kanban Comercial"** na barra lateral, seção "Principal", **logo abaixo de "Agenda Mensal"** (`data-page="comercial"`). Ao abrir, o título do topo mostra "Kanban Comercial". Visível para todo membro ativo (`ceo` e `staff`). No celular, aparece no menu lateral; a barra inferior não muda. |
| RC-02 | **Colunas fixas**, nesta ordem: Lead, Qualificação, Reunião, Proposta, Negociação, Ganho, Perdido (ids na §4). O cabeçalho de cada coluna mostra o nome, a quantidade de cartões e a soma dos valores em R$ (sem soma quando for zero). |
| RC-03 | **Criar.** Botão **"＋ Nova oportunidade"** na barra de ferramentas da página (e o botão de ação do topo, quando a página está aberta) abre o modal vazio: etapa = Lead, responsável = quem está logado. Campos e limites na §4. Ao salvar, o cartão aparece na coluna escolhida e o documento é gravado. |
| RC-04 | **Validar.** Empresa é obrigatória (depois de tirar espaços das pontas). Sem empresa: mensagem **"Informe o nome da empresa."** no modal e nada é gravado. Valor negativo ou não numérico: **"Informe um valor válido (ou deixe em branco)."** Textos acima do limite são impedidos pelo `maxlength` do campo. |
| RC-05 | **Editar.** Clicar no cartão abre o mesmo modal preenchido. Salvar grava o documento inteiro da oportunidade. |
| RC-06 | **Mudar de etapa** de dois jeitos: arrastando o cartão para outra coluna, ou trocando o campo "Etapa" no modal. Ao mudar de etapa: `stageChangedAt` = hoje; ao entrar em Ganho ou Perdido, `closedAt` = hoje; ao voltar para uma etapa aberta, `closedAt` = `null` e `lostReason` = `""`. Arrastar para a mesma coluna não grava nada. Ao arrastar, um aviso confirma: "Movida para <Etapa>". |
| RC-07 | **Perdido.** O campo **"Motivo da perda"** só aparece no modal quando a etapa é Perdido; é opcional. Arrastar para Perdido mostra o aviso "Movida para Perdido. Abra o cartão para registrar o motivo." |
| RC-08 | **Excluir.** No modal de uma oportunidade existente, botão **"Excluir"** pede confirmação (`confirm`, padrão do app): **"Excluir a oportunidade "<Empresa>"? Não dá para desfazer."** Confirmado, o cartão some e o documento é apagado. |
| RC-09 | **Cartão** mostra: empresa (destaque), nome do contato, valor em R$, avatar do responsável, próximo passo com a data, e "Nesta etapa há N dias" (de `stageChangedAt`; "Nesta etapa desde hoje" quando N = 0, para não confundir com a data do próximo passo). Data do próximo passo **antes de hoje** numa etapa aberta: marcada como **atrasada** (cor de urgente + texto "atrasado"); igual a hoje: "hoje". Em Ganho e Perdido o cartão mostra a data de fechamento e, em Perdido, o motivo (se houver). |
| RC-10 | **Filtros**: busca por texto (empresa, contato, próximo passo; sem diferenciar maiúsculas nem acentos) e Responsável (Todos + pessoas ativas). Os filtros valem só durante a sessão e voltam ao padrão ao sair. |
| RC-11 | **Resumo** acima do quadro, respeitando os filtros: **Em aberto** (quantidade e soma das etapas Lead a Negociação), **Ganhos no mês** (quantidade e soma com `closedAt` no mês corrente) e **Perdidos no mês** (quantidade com `closedAt` no mês corrente). |
| RC-12 | **Ordem dentro da coluna.** Etapas abertas: data do próximo passo mais próxima primeiro (sem data por último); empate pela criação mais recente. Ganho e Perdido: fechamento mais recente primeiro. |
| RC-13 | **Tempo real.** Oportunidade criada, alterada, movida ou excluída por outra pessoa aparece sem recarregar a página. O quadro não é redesenhado enquanto a pessoa digita no modal; ele se atualiza ao fechar o modal. |
| RC-14 | **Conflito de exclusão.** Se a oportunidade aberta no modal for excluída por outra pessoa, ao salvar aparece **"Essa oportunidade foi excluída por outra pessoa."**, o modal fecha e nada é gravado (não ressuscita o documento). |
| RC-15 | **Sessão.** O app só lê e grava oportunidades com sessão válida (igual ao resto do app). Ao sair: para de ouvir o banco, zera a lista e os filtros e apaga o cache local (`fluxo_deals`, já coberto pela limpeza das chaves `fluxo_*`). |

### 2.2 Não funcionais

| ID | Requisito |
|---|---|
| RNC-01 | **Segurança de texto.** Todo texto vindo de dados passa por `escHtml` ao montar HTML; `contactInfo` é texto puro, **nunca vira link**. Nada de `onclick` montado com texto de dados: o cartão leva só o `data-deal-id` (UUID) e o handler acha a oportunidade pelo id. |
| RNC-02 | **Sem dependências novas.** Reaproveitar Sortable 1.15.2 (já no app), as funções existentes (`fbWrite`, `syncTrack`, `parseStored`, `escHtml`, `toast`, `avatarHtml`, `segHtml`, `activePeople`, `meId`) e os estilos do Kanban de tarefas (`.kanban-board`, `.kanban-col`). Nenhum script ou CDN novo. |
| RNC-03 | **Visual.** Usa os tokens de cor da identidade VRA nos dois temas (claro e escuro); nenhuma cor fixa nova fora dos tokens. **Sem barra de rolagem horizontal no computador** (pedido do usuário, 2026-12-03): as colunas dividem a largura disponível — 7 lado a lado com a janela a partir de 1440 px, 4 por fileira de 1024 a 1439 px e 2 por fileira de 769 a 1023 px (em 1366 px as 7 colunas ficavam estreitas demais e quebravam palavras). No celular (até 768 px) o quadro desliza na horizontal com o dedo. |
| RNC-04 | **Edição mínima** no `public/index.html`: só os pontos da §3.2. Identificadores novos em inglês com prefixo `cm`; texto de interface em pt-BR. |
| RNC-05 | **LGPD.** Só os campos da §4 (minimização). O modal avisa, abaixo de Observações: "Não registre CPF, dados bancários ou dados sensíveis." Nada de dado de oportunidade em `console.*` (registrar só `e.code`/`e.name`). Excluir apaga de verdade (sem lixeira). |
| RNC-06 | **Desempenho.** Desenhar o quadro com 200 oportunidades sem travar a tela (uma montagem de `innerHTML` por render, sem render por cartão). |

## 3. Design técnico

### 3.1 Armazenamento: um documento por oportunidade

Coleção **`fluxo_deals/{dealId}`**, um documento por oportunidade, no envelope
de sempre (`StoredDocument`: `{ data, updatedBy, updatedAt }`), com `data` =
`JSON.stringify(deal)`.

Por que um documento por oportunidade (e não um documento único como
`fluxo/tasks`): duas pessoas editando oportunidades diferentes não se
sobrescrevem, não há o limite de 1 MiB de um documento só, e é o mesmo padrão
já usado em `fluxo_clients` e o rumo da Fase 2. Não exige ADR novo: segue a
decisão já tomada para clientes.

- **`dealId`** = `crypto.randomUUID()` gerado no navegador (o app roda em
  `https://` e `localhost`, contextos seguros). Duas pessoas criando ao mesmo
  tempo não colidem (o `Date.now()` dos clientes poderia colidir).
- `deal.id` é sempre igual ao `dealId` do documento.

### 3.2 Pontos de mudança no `public/index.html`

Achar com `grep -n`; os números de linha mudam.

| Onde | O que muda |
|---|---|
| Barra lateral, seção "Principal" | Novo `nav-item` `data-page="comercial"` **depois** do de `mensal`, com ícone SVG no estilo dos outros e `data-testid="nav-comercial"` |
| Páginas (depois de `#page-mensal`) | Nova `<div class="page" id="page-comercial">`: cabeçalho, resumo, barra de ferramentas (busca, responsável, "＋ Nova oportunidade") e `#cmBoard` |
| Modais (junto dos outros `.modal-overlay`) | Novo `#cmDealModal` com o formulário da §4. Por ser `.page`/`.modal-overlay`, a limpeza de sessão (`sessionTemplates`) já o restaura no logout |
| Estado global | `let deals = []`, `cmOwnerFilter = 'all'`, `cmEditingId = null` |
| `showPage` | título `comercial: 'Kanban Comercial'` e `if(page === 'comercial') renderCommercial();` |
| `renderCurrentPage` | `else if(id==='comercial') renderCommercial();` |
| `updateTopbarAction` | página `comercial` → botão "＋ Nova oportunidade" chamando `cmOpenDealModal()` |
| `renderPeopleUI` | filtro de responsável (`segHtml`) e opções do select de responsável do modal |
| `startSessionUi` | `deals = loadCachedArray('fluxo_deals', [])` |
| `syncFromFirebase` | listener `onSnapshot(collection(db, 'fluxo_deals'))` no padrão do de clientes (§3.3) |
| `stopSession` | `deals = []; cmOwnerFilter = 'all'; cmEditingId = null;` |
| CSS | Só o que o Kanban de tarefas não cobre (resumo, cartão, marca "atrasado"), com prefixo `.cm-` e tokens existentes |

Funções novas (nomes sugeridos): `renderCommercial`, `cmOpenDealModal(id?)`,
`cmCloseDealModal`, `cmSaveDeal`, `cmDeleteDeal`, `cmMoveDeal(id, stage)`,
`saveDeal(deal)`, `removeDeal(id)`, `cmPersist`, `isDealData`, `cmFormatBRL`,
e as constantes `CM_STAGES` e `CM_SOURCES` (§4).

### 3.3 Leitura em tempo real e escrita

- **Listener** (dentro de `syncFromFirebase`, empurrado em `syncUnsubscribers`):
  igual ao de `fluxo_clients` — `parseStored(d, isDealData)` por documento,
  descarta os ilegíveis, não apaga o local por causa de um snapshot vazio vindo
  do cache, chama `syncSnapshotOk`, grava o cache (`cmPersist`) e redesenha se a
  página estiver aberta e o modal fechado (RC-13).
- **`isDealData` (leitor tolerante)**: objeto (não array) com `id` e `company`
  textos não vazios e `stage` entre os ids da §4. Campos a mais são ignorados;
  campos ausentes ganham o padrão da §4 na leitura.
- **Escrita**: `saveDeal(deal)` → `cmPersist()` + `fbWrite(['fluxo_deals', deal.id], deal)`
  (documento inteiro, nunca parcial). `removeDeal(id)` →
  `syncTrack(deleteDoc(doc(db, 'fluxo_deals', id)))`. Erros de gravação já são
  tratados por `syncTrack` (mensagem na barra de sincronização).
- **Ordem de publicação em produção**: **regras primeiro, depois o app** (o
  contrário do cutover do login). As regras novas só acrescentam uma coleção e
  não mudam nada para o app atual; já o app novo sem as regras recebe
  `permission-denied` ao ouvir `fluxo_deals` e mostra erro de leitura.

### 3.4 Threat model rápido (STRIDE)

| Ameaça | Cenário | Mitigação |
|---|---|---|
| **S**poofing | Alguém sem conta lê ou grava oportunidades | Regras: só `isMember()` (logado + perfil ativo); testes K01–K02 |
| **T**ampering | Texto malicioso no nome da empresa vira script na tela de todos (XSS armazenado) | `escHtml` em todo texto; nenhum handler montado com dado; `contactInfo` nunca vira link; E2E KE06 |
| **T**ampering | Membro grava documento fora do formato ou em nome de outro | `validPayload()` (só `data`/`updatedBy`/`updatedAt`, `updatedBy == uid`, `updatedAt == request.time`, ≤ 900 000 caracteres) e `dealId` com formato fixo; K04, K07 |
| **R**epudiation | "Quem mudou esta oportunidade?" | `updatedBy`/`updatedAt` da última gravação, garantidos pelas regras. Sem histórico (aceito; Fase 2) |
| **I**nformation disclosure | Dados de contato de possíveis clientes expostos | Leitura só para membros ativos; minimização dos campos; nada em logs (RNC-05) |
| **D**enial of service | Documento gigante ou milhares de gravações | Limite de 900 000 caracteres nas regras e `maxlength` nos campos; time pequeno e autenticado; cotas do plano Spark acompanhadas |
| **E**levation of privilege | Equipe exclui oportunidade que só CEO deveria | Decisão: todo membro edita e exclui (igual a clientes, Q-K2). Se mudar, regra por `role` só nesta coleção |

## 4. Modelo de dados

### 4.1 `Deal` (conteúdo decodificado de `fluxo_deals/{dealId}`)

O app **sempre grava todos os campos** (texto vazio = `""`, data ou valor
vazio = `null`); na leitura, campo ausente recebe o padrão abaixo.

| Campo | Tipo | Regra | Padrão na leitura |
|---|---|---|---|
| `id` | string | igual ao `dealId`; `^[A-Za-z0-9_-]{1,64}$` (UUID) | — (obrigatório) |
| `company` | string | 1–120 caracteres, sem espaços nas pontas | — (obrigatório) |
| `contactName` | string | 0–120 | `""` |
| `contactInfo` | string | 0–120; telefone, e-mail ou @, texto livre | `""` |
| `value` | number \| null | R$, ≥ 0, até 99 999 999,99, duas casas | `null` |
| `stage` | enum | ids da tabela 4.2 | — (obrigatório) |
| `owner` | string | `personId` de uma pessoa (`PEOPLE`) | `""` (cartão sem avatar) |
| `source` | enum \| `""` | ids da tabela 4.3 | `""` |
| `nextStep` | string | 0–200 | `""` |
| `nextStepDate` | DateString \| null | `YYYY-MM-DD` | `null` |
| `notes` | string | 0–2 000 | `""` |
| `lostReason` | string | 0–200; só preenchido em `lost` | `""` |
| `createdAt` | DateString | dia da criação | `null` |
| `createdBy` | string | `personId` de quem criou | `""` |
| `stageChangedAt` | DateString | dia da última mudança de etapa | `createdAt` |
| `closedAt` | DateString \| null | dia em que entrou em `won`/`lost`; `null` nas abertas | em `won`/`lost`: `stageChangedAt`; nas abertas: `null` |

Exemplo:

```json
{
  "id": "6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b10",
  "company": "Padaria Pão Dourado",
  "contactName": "Marina",
  "contactInfo": "(11) 90000-0000",
  "value": 2500,
  "stage": "proposal",
  "owner": "Vinicius",
  "source": "referral",
  "nextStep": "Ligar para tirar dúvidas da proposta",
  "nextStepDate": "2026-12-05",
  "notes": "",
  "lostReason": "",
  "createdAt": "2026-12-01",
  "createdBy": "Vinicius",
  "stageChangedAt": "2026-12-03",
  "closedAt": null
}
```

### 4.2 Etapas (`CM_STAGES`)

| Ordem | `id` | Rótulo | Fechada? |
|---|---|---|---|
| 1 | `lead` | Lead | não |
| 2 | `qualify` | Qualificação | não |
| 3 | `meeting` | Reunião | não |
| 4 | `proposal` | Proposta | não |
| 5 | `negotiation` | Negociação | não |
| 6 | `won` | Ganho | sim |
| 7 | `lost` | Perdido | sim |

### 4.3 Origens (`CM_SOURCES`)

`referral` Indicação · `instagram` Instagram · `website` Site ·
`outbound` Prospecção ativa · `event` Evento · `other` Outro.
No modal, a primeira opção do select é "—" (`""`, sem origem).

### 4.4 Modal: campos, ordem e rótulos

| Rótulo | Campo | Controle | `data-testid` |
|---|---|---|---|
| Empresa * | `company` | `input type="text" maxlength="120"` | `cm-company` |
| Contato | `contactName` | `input type="text" maxlength="120"` | `cm-contact-name` |
| Telefone, e-mail ou @ | `contactInfo` | `input type="text" maxlength="120"` | `cm-contact-info` |
| Valor estimado (R$) | `value` | `input type="number" min="0" step="0.01"` | `cm-value` |
| Etapa | `stage` | `select` com as 7 etapas | `cm-stage` |
| Responsável | `owner` | `select` com as pessoas ativas | `cm-owner` |
| Origem | `source` | `select` com "—" + as 6 origens | `cm-source` |
| Próximo passo | `nextStep` | `input type="text" maxlength="200"` | `cm-next-step` |
| Data do próximo passo | `nextStepDate` | `input type="date"` | `cm-next-date` |
| Motivo da perda (só em Perdido) | `lostReason` | `input type="text" maxlength="200"` | `cm-lost-reason` |
| Observações | `notes` | `textarea maxlength="2000"` + aviso de LGPD | `cm-notes` |

Botões: "Salvar" (`cm-save`), "Cancelar", e "Excluir" (`cm-delete`, só ao
editar). Mensagem de validação em `cm-error`.

## 5. Contratos

### 5.1 Documento no Firestore

`contracts/openapi.v1.yaml` ganha `DealDocument` (`x-firestore-path:
fluxo_deals/{dealId}`, `allOf: StoredDocument`) e `Deal` (§4.1). A versão vai
de 1.0.0 para **1.1.0**: mudança só aditiva (coleção nova), compatível com o
app atual, que não lê essa coleção.

### 5.2 Regras do Firestore (Onda K1)

Acrescentar, antes do bloco final que nega tudo:

```
// Kanban Comercial — docs/specs/kanban-comercial.md §3.1
// Um documento por oportunidade; todo membro ativo lê, cria, edita e exclui (Q-K2).
match /fluxo_deals/{dealId} {
  allow read: if isMember();
  allow create, update: if isMember()
    && dealId.matches('^[A-Za-z0-9_-]{1,64}$')
    && validPayload();
  allow delete: if isMember();
}
```

Subcoleções de `fluxo_deals/{id}` continuam negadas pelo bloco final.

## 6. Edge cases e tratamento de erros

| Caso | Comportamento |
|---|---|
| Documento ilegível ou fora do formato no banco | Ignorado na lista (como em clientes); os outros aparecem normalmente |
| Responsável que virou inativo ou saiu de `PEOPLE` | O cartão continua aparecendo; o avatar mostra o que `avatarHtml` mostra para id desconhecido; no modal, o select mostra a pessoa como opção extra "(inativo)" para não trocar sem querer |
| Sem conexão | Gravação fica pendente e a barra de sincronização avisa (comportamento atual do `syncTrack`); o cache local mantém o que a pessoa vê |
| `permission-denied` (perfil desativado no meio da sessão) | Fluxo atual: `verifyAccessAfterDenied` encerra a sessão se o perfil não vale mais |
| Duas pessoas editam a **mesma** oportunidade ao mesmo tempo | A última gravação vence (aceito; documentos diferentes não se afetam) |
| Oportunidade aberta no modal é excluída por outra pessoa | RC-14 |
| Arrastar e soltar na mesma coluna | Nada é gravado |
| Valor em branco | `null`; o cartão não mostra valor e a soma ignora |
| Busca com acento ("pão" acha "Pao") | Comparar com `normalize('NFD')` sem diacríticos, em minúsculas |
| Quadro vazio | Cada coluna mostra "Sem oportunidades"; o resumo mostra zeros |

## 7. Plano de testes

### 7.1 Regras (unitário, Firestore Emulator) — `tests/rules/`

| ID | Caso | Esperado |
|---|---|---|
| K01 | Anônimo: get, list, create (payload bem formado) e delete em `fluxo_deals` | Nega tudo |
| K02 | Logado sem perfil e logado com `active: false`: get, list, create, delete | Nega tudo |
| K03 | Membro ativo `ceo` e `staff`: get, list e create com payload válido | Permite |
| K04 | Create/update sem `updatedBy`, com `updatedBy` de outro uid, com `updatedAt` ≠ `request.time`, com chave extra, com `data` não texto e com `data` de 900 001 caracteres | Nega |
| K05 | Membro atualiza oportunidade criada por outro membro (payload válido) | Permite |
| K06 | Membro apaga oportunidade | Permite |
| K07 | `dealId` com espaço, com ponto ou com 65 caracteres; gravação em subcoleção `fluxo_deals/{id}/x/y` | Nega |
| K08 | Suíte inteira (R01–R13, X01–X17) continua verde | Verde |

### 7.2 Ponta a ponta (Playwright, emuladores) — `tests/e2e/comercial.spec.ts`

Login pelos usuários da fixture (`ceo` = Bruno, `staff` = Vinicius); dados
conferidos pelo REST do emulador (helpers de `tests/e2e/support/emulator.ts`).

| ID | Caso | Esperado |
|---|---|---|
| KE01 | `staff` logado vê "Kanban Comercial" logo depois de "Agenda Mensal" na barra lateral; abre e vê as 7 colunas na ordem da §4.2 | Item e colunas visíveis, título do topo "Kanban Comercial" |
| KE02 | Criar oportunidade (empresa + valor 1500) | Cartão na coluna Lead; `fluxo_deals/{id}` existe com `updatedBy` = uid do `staff`, `data.company` certo, `data.id` = id do documento, `data.stage` = `lead`, `data.createdBy` = `Vinicius` |
| KE03 | Salvar sem empresa | `cm-error` com "Informe o nome da empresa." e nenhum documento novo |
| KE04 | Editar a etapa no modal para Proposta | Cartão na coluna Proposta; gravado `stage` = `proposal` e `stageChangedAt` = hoje |
| KE05 | Arrastar cartão de Lead para Negociação | Gravado `stage` = `negotiation` (se o arrasto nativo do Playwright não acionar o Sortable, usar `mouse.down/move/up` em passos) |
| KE06 | Empresa `<img src=x onerror="window.__xss=1">` | Texto aparece literal no cartão; `window.__xss` continua `undefined` |
| KE07 | Outra sessão (contexto novo, `ceo`) cria oportunidade | Aparece na primeira sessão sem recarregar |
| KE08 | Excluir com confirmação | Cartão some; o documento deixa de existir |
| KE09 | Duas oportunidades abertas de 1000 e 2500 e uma ganha hoje de 700 | `cm-summary-open` contém "2" e "R$ 3.500"; `cm-summary-won` contém "1" e "R$ 700" |
| KE10 | Mover para Perdido pelo modal com motivo, depois voltar para Lead | Em Perdido: `closedAt` = hoje e `lostReason` gravado; de volta em Lead: `closedAt` = `null` e `lostReason` = `""` |

Os testes de login E01–E09 continuam verdes.

### 7.3 Manual (antes de publicar)

Prints do quadro com dados fictícios nos dois temas, no computador e no
celular; conferir arrastar com o mouse e com o dedo (celular).

## 8. Questões em aberto e padrões adotados

| ID | Questão | Padrão adotado (até o usuário dizer outra coisa) |
|---|---|---|
| Q-K1 | Qual é a **segunda aba** que o usuário quer criar? | **Aberta** — perguntado em 2026-12-03; ganha spec própria |
| Q-K2 | Quem vê e quem edita? Equipe pode excluir? | Todo membro ativo vê, edita e exclui (igual a Tarefas e clientes) |
| Q-K3 | As etapas servem para a VRA? | Lead → Qualificação → Reunião → Proposta → Negociação → Ganho / Perdido; trocar rótulos é barato, trocar ids exige migração |
| Q-K4 | O valor é mensal (recorrente) ou total? | Um campo só, "Valor estimado (R$)", sem recorrência |
| Q-K5 | Oportunidade ganha deve virar cliente no Health Score? | Fora desta versão; proposta K6 no plano, só com OK do usuário |
| Q-K6 | Ganho e Perdido crescem para sempre na tela | Mostram tudo nesta versão; se ficar grande, filtrar por período (evolução) |

## 9. Interfaces congeladas

Combinados que as ondas paralelas (K1 regras, K2 tela, K3 E2E) usam sem
conversar entre si. Mudar qualquer item exige atualizar esta seção **antes**,
pelo manager, e avisar as ondas.

- Caminho `fluxo_deals/{dealId}`, envelope `StoredDocument` e `Deal` da §4.1;
  ids de etapa e origem da §4.2 e §4.3.
- Página `#page-comercial`; `data-page="comercial"`; título "Kanban Comercial".
- Mensagens exatas: "Informe o nome da empresa.", "Informe um valor válido (ou
  deixe em branco).", "Essa oportunidade foi excluída por outra pessoa.",
  confirmação "Excluir a oportunidade "<Empresa>"? Não dá para desfazer.".
- Seletores `data-testid`:

| `data-testid` | Elemento |
|---|---|
| `nav-comercial` | Item "Kanban Comercial" da barra lateral |
| `cm-board` | Contêiner das colunas |
| `cm-col-<stage>` | Corpo de cada coluna (onde ficam os cartões), ex.: `cm-col-lead`; também com `data-stage="<stage>"` |
| `cm-card` | Cada cartão; com `data-deal-id="<id>"` |
| `cm-new` | Botão "＋ Nova oportunidade" da barra de ferramentas da página |
| `cm-search` | Campo de busca |
| `cm-owner-filter` | Contêiner do filtro de responsável |
| `cm-summary-open`, `cm-summary-won`, `cm-summary-lost` | Os três números do resumo (RC-11) |
| `cm-modal` | O `.modal-overlay` do formulário |
| campos do modal | Tabela da §4.4 |
| `cm-save`, `cm-delete`, `cm-error` | Botões e mensagem do modal |
