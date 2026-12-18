# Spec — Leads do Meta Ads no Fluxo, com aviso no WhatsApp

- **Status**: escrita pelo manager em 2026-12-10 com as decisões do usuário
  (§8). Execução pelos workers `wk1`, `wk2` e `wk3`; o manager revisa toda
  entrega. Nada vai para produção sem confirmação do usuário.
- **Origem**: pedido do usuário em 2026-12-10. Ele quer validar e depois
  construir a integração "anúncio Meta → formulário BRForms → webhook →
  Firestore → aviso interno no WhatsApp", sem mensagem para o lead. A
  arquitetura passou por duas rodadas de validação crítica com o AISAC
  (pesquisa em fontes oficiais e threat model STRIDE) e por uma revisão de
  outra IA ("Sexta-feira"). As decisões finais estão na §8.
- **Plano de ondas**: [`docs/plan/implementation-waves.md`](../plan/implementation-waves.md), ondas LD0–LD9 (fase 2: LD10–LD14).
- **ADR**: [`docs/adr/0003-cloud-functions-blaze-webhook.md`](../adr/0003-cloud-functions-blaze-webhook.md):
  primeiro backend do projeto (Cloud Functions 2nd gen) e passagem para o
  plano Blaze.
- **Contrato**: [`contracts/openapi.v1.yaml`](../../contracts/openapi.v1.yaml)
  1.6.0. Traz o primeiro `path` HTTP (`POST /brformsWebhook`) e os documentos
  `Lead`, `LeadTracking` e `LeadMeta`, gravados **sem** o envelope
  `{ data: "<JSON>" }`.
- **Regras do Firestore**: `fluxo_leads` (só CEO lê e muda o status; ninguém
  cria pelo app), `fluxo_lead_tracking` e `fluxo_lead_meta` (ninguém acessa
  pelo app).

Datas de consulta das fontes: todas em 2026-12-10. **[Fato]** = lido em fonte
oficial; **[Inferência]** = conclusão do manager; **[Não confirmado]** = a
fonte não disse ou não abriu.

## 1. Visão geral

| # | Hoje | Depois |
|---|------|--------|
| 1 | O lead que preenche o formulário do BRForms só aparece no painel do BRForms. Ninguém do time é avisado. | O BRForms manda cada resposta para uma Cloud Function, que grava o lead em `fluxo_leads` e escolhe um **responsável** por rodízio entre os CEOs. |
| 2 | Lead qualificado espera alguém abrir o BRForms. | Lead qualificado gera **na hora** um aviso no WhatsApp (template oficial, número dedicado "Alertas VRA") para os 4 CEOs. A partir do 11º qualificado do dia, o aviso vai só para o responsável. Lead não qualificado não avisa. |
| 3 | Não há onde trabalhar o lead no CRM. | Aba **Leads** (só CEOs): lista, status, responsável, nota, contador de novos, selo de aviso que falhou e aviso de possível duplicado. |
| 4 | Sem backup agendado (S2 pendente) e plano Spark. | Plano **Blaze** com orçamento, alertas e teto de gasto nas Functions. **Backup diário agendado** antes de ligar a integração. |
| 5 | Dois pontos montam HTML sem escape e ids do banco entram em `onclick`. | Os dois pontos escapados e ids validados na leitura, antes de o primeiro dado vindo de fora do time entrar no banco. |

Fora do escopo do MVP (vai para a fase 2, §10):

- reenvio periódico de aviso e webhook de status da Meta;
- resumo diário;
- detecção de repetido no servidor (`lead_keys` com HMAC);
- Envio **automático** de lead para o Kanban (o envio manual sem dados pessoais é o RLD-48);
- evento de volta para a Meta (Conversions API);
- qualquer mensagem para o lead.

## 2. Requisitos

### 2.1 Recebimento do webhook (Cloud Function `brformsWebhook`)

- **RLD-01** — A função aceita só `POST` no próprio caminho. Qualquer outro
  método ou caminho responde **404** sem corpo.
- **RLD-02** — Autenticação pelo parâmetro `token` da URL (o BRForms não
  assina o envio; **[Fato]** [brforms.com/ajuda/webhook](https://brforms.com/ajuda/webhook)).
  - O token é comparado em tempo constante com dois slots, `BRFORMS_TOKEN_CURRENT`
    e `BRFORMS_TOKEN_NEXT`, para trocar o token sem parar o recebimento.
  - Token ausente, errado ou slot vazio responde **404**, a mesma resposta de
    um caminho inexistente.
  - Cada token tem pelo menos 32 bytes aleatórios (base64url).
- **RLD-03** — Corpo de no máximo **16 KB**; acima disso, **413**. Corpo que
  não é JSON ou que não segue o schema mínimo (§5.1) responde **400** sem
  detalhe.
- **RLD-04** — `form.id` precisa estar em `ALLOWED_FORM_IDS`. Fora da lista:
  **404**.
- **RLD-05** — `submission.id` precisa casar com `^[A-Za-z0-9_-]{1,64}$`;
  senão, **400**. O id do documento é sempre `brf_<submission.id>`, montado
  só depois da validação. Nenhum outro valor do payload entra num caminho do
  banco.
- **RLD-06** — **Idempotência.** O lead é criado numa transação que primeiro
  lê `fluxo_leads/brf_<id>`. Se já existe, a função responde **204** sem
  gravar e sem avisar. Assim, reenvios do BRForms, que **[Fato]** tenta de
  novo duas vezes em seguida e depois de hora em hora, nunca apagam o
  trabalho do time nem duplicam o aviso.
- **RLD-07** — O documento é montado **campo a campo** a partir da §4.1. Nada
  do payload é copiado inteiro. Campos extras são ignorados. `status`,
  `assignedTo`, `receivedAt`, `retainUntil` e `notify` vêm sempre do
  servidor.
- **RLD-08** — **Mapeamento das respostas.** `submission.answers` (chave = texto
  da pergunta) é mapeado para `contact.name`, `contact.email`,
  `contact.phoneRaw` e `revenueRange` por `FIELD_MAP`: uma lista de apelidos
  por campo, comparados sem acento e sem diferença de maiúsculas.
  - Se algum dos 3 campos de contato não for achado, o lead é gravado mesmo
    assim, com `mappingOk: false`. **Nunca** recusar um lead por mapeamento:
    renomear uma pergunta no BRForms muda a chave.
  - Todas as respostas cruas vão em `answers` (lista de pares).
- **RLD-09** — `submission.created_at` vem em UTC no formato
  `AAAA-MM-DD HH:MM:SS` (**[Fato]**, mesma página).
  - `submittedAt` recebe a data e hora lida como UTC; se o texto não for
    reconhecido, fica `null`.
  - `submittedAtRaw` guarda o texto original (até 32 caracteres).
- **RLD-10** — **Lead qualificado, decidido pela função.** O webhook do
  BRForms só manda `events: ["lead"]`: a ação "enviar evento Meta
  personalizado" da aba Lógica serve ao Pixel e à CAPI e **não** aparece em
  `events` (**[Fato]**, 3 envios de teste com a v7 publicada, 2026-12-11).
  Por isso `formQualified` (nome mantido) é calculado a partir de
  `submission.answers`, pela regra `QUALIFY_RULES`:
  - **Faturamento** (obrigatório): a resposta começa com uma das faixas
    aceitas. Padrão: **a partir de R$ 40 mil** (decisão do usuário,
    2026-12-11), isto é, "Acima de R$ 40 mil até R$ 80 mil", "Acima de R$ 50
    mil até R$ 100 mil" e "Acima de R$ 100 mil". Faturamento ausente, "Não
    sei informar", "Prefiro conversar sobre isso..." e todas as faixas
    menores **não qualificam**.
  - **Momento da empresa** e **início das melhorias**: a resposta **não**
    pode começar com uma resposta fraca. Padrão de momento: "Comecei a vender
    e estou formando minha base de clientes" e "Estou estruturando o negócio
    e ainda não vendo". Padrão de início: "Depois de 90 dias" e "Estou
    pesquisando e ainda não defini um prazo". Pergunta não encontrada **não
    bloqueia**; faturamento não encontrado bloqueia (e `mappingOk: false`
    avisa na aba Leads).
  - Comparação: sem acento, sem diferença de maiúsculas, sem espaços nas
    pontas, sem ponto final, por **começo do texto**.
  - `QUALIFY_RULES` é um parâmetro JSON (não secreto), com os apelidos de
    cada pergunta e as listas acima. Ajustar o corte é mudar o parâmetro e
    publicar a função, sem mexer no código.
- **RLD-11** — A resposta só sai **depois** de gravar e de tentar o aviso
  (RLD-24).
  - **[Inferência]** Numa Cloud Function, trabalho depois da resposta não tem
    CPU garantida.
  - Se passar dos 10 s do BRForms, o reenvio cai no RLD-06 e não repete o
    aviso.
  - Falha ao gravar no Firestore responde **503**, e o BRForms tenta de novo.
- **RLD-12** — Logs estruturados (JSON) **sem dado pessoal**: só `leadId`,
  `formId`, resultado (`created`, `duplicate`, `rejected:<motivo>`), modo e
  contagem do aviso, e `e.code`. Nunca o corpo, a URL (tem o token), os
  cabeçalhos, nome, e-mail ou telefone.

### 2.2 Responsável e aviso no WhatsApp

- **RLD-20** — **Todo lead nasce com responsável** (`assignedTo` = `personId`)
  escolhido por **rodízio** entre os donos de lead.
  - Donos = os `personId` de `LEAD_OWNERS`, na ordem configurada, que tenham
    perfil em `fluxo_users` com `active == true` e `role == 'ceo'`.
  - Dois contadores separados em `fluxo_lead_meta/rotation`: um para leads
    qualificados e outro para os demais. Assim os qualificados também se
    dividem por igual.
  - O rodízio acontece na mesma transação da criação (RLD-06).
- **RLD-21** — Sem nenhum dono ativo, o lead é gravado com
  `assignedTo: null` e `notify.status = 'no_recipients'`. O erro aparece no
  log, com o código e sem dado pessoal.
- **RLD-22** — **Quem recebe o aviso.** Só lead com `formQualified == true`.
  - Do 1º ao `ALERT_ALL_MAX_PER_DAY`º qualificado do dia (padrão **10**, dia
    no fuso `America/Sao_Paulo`), o aviso vai para todos os donos ativos que
    tenham telefone em `ALERT_RECIPIENTS`. Modo `all`.
  - Do 11º em diante, vai só para o responsável. Modo `owner`.
  - O contador do dia fica em `fluxo_lead_meta/day_<AAAA-MM-DD>`, na mesma
    transação.
- **RLD-23** — **Teto contra ataque de volume.** Passado
  `ALERT_MAX_PER_HOUR` avisos de lead na hora (padrão **20**, contados em
  `fluxo_lead_meta/hour_<AAAA-MM-DDTHH>`), nenhum aviso sai. O lead é gravado
  com `notify.status = 'capped'`. O CRM continua mostrando tudo.
  - **Teto diário (decisão D8, 2026-12-11).** Além do teto por hora, vale
    `ALERT_MAX_PER_DAY` avisos por dia (padrão **100**, contados no mesmo
    documento de contador do dia). Passado o teto, `notify.status = 'capped'`.
  - **Sem reaviso do mesmo contato em 24 h.** Se o `phoneE164` (ou, na falta
    dele, o e-mail normalizado) já gerou aviso nas últimas 24 h, o novo lead é
    gravado normalmente, mas sem aviso (`notify.status = 'duplicate_contact'`).
    Guardar só o HMAC do contato (como no RLD-25/§CAPI), nunca o dado cru.
- **RLD-24** — **Envio.** Template `WHATSAPP_TEMPLATE_NAME`, idioma `pt_BR`,
  pela Cloud API (`POST https://graph.facebook.com/<GRAPH_API_VERSION>/<WHATSAPP_PHONE_NUMBER_ID>/messages`).
  - Um envio por destinatário, em paralelo, com tempo limite de **3 s**.
  - **1 nova tentativa** só para erro 5xx, 429 ou tempo esgotado.
  - Sem SDK: `fetch` nativo.
- **RLD-25** — **Parâmetros do template** (texto na §5.4), todos limpos
  antes do envio:
  - `{{1}}` = primeiro nome do lead:
    - normalizado (NFC);
    - só letras, apóstrofo e hífen, até 30 caracteres;
    - corta no primeiro caractere fora disso;
    - vazio vira `"Sem nome"`.
  - `{{2}}` = faixa de faturamento:
    - só letras, dígitos, espaço e `$ , + – -`, até 40 caracteres;
    - sem ponto, barra, dois-pontos ou arroba, para não virar link;
    - vazio vira `"não informada"`.
  - `{{3}}` = nome do responsável (`fluxo_users.name`), limpo como o `{{1}}`.
  - Botão de URL: sufixo = id do lead (já validado no RLD-05).
  - Telefone e e-mail do lead **nunca** entram no aviso.
  - Destinatários vêm **só** da configuração, nunca do payload.
- **RLD-26** — O resultado vai para `notify` no lead (§4.1):
  - `sent`: todos ok;
  - `partial`: alguns falharam;
  - `failed`: todos falharam;
  - `capped`;
  - `not_qualified`;
  - `no_recipients`;
  - `duplicate_contact` (o mesmo contato já gerou aviso nas últimas 24 h).

  Junto vão `mode`, `recipients`, `okCount`, `errorCodes` (códigos da Meta,
  no máximo 5) e `at`. Ver o selo do RLD-45.
- **RLD-27** — Aceite por escrito de cada CEO para receber os avisos,
  registrado fora do repositório antes de ligar (LD1). No repositório fica só
  a data, sem os números.

### 2.3 Aba Leads (`public/index.html`)

- **RLD-40** — Item de navegação **"Leads"** logo abaixo de "Semana do Cliente" (depois de Comercial,
  Social Media e o item de aprovação; os testes antigos SE01 e CWE01 fixam essa ordem),
  visível **só para CEO** (`iAmCeo()`). Equipe não vê, e as regras negam
  (RLD-60). Badge com o número de leads `new` atribuídos a mim.
  (Desde 2026-12-18, RLD-54: conta os meus leads ainda não enviados ao Kanban.)
- **RLD-41** — Leitura em tempo real só dos 100 mais recentes:
  `onSnapshot(query(collection(db, 'fluxo_leads'), orderBy('receivedAt', 'desc'), limit(100)))`.
  - O listener só é ligado para CEO, depois do login, como os demais.
  - Leads ficam **só em memória**: nada vai para o `localStorage`.
- **RLD-42** — Ao ler o snapshot, descartar documento cujo id não case com
  `^brf_[A-Za-z0-9_-]{1,64}$` ou cujo `status` esteja fora do enum (§4.1).
  Avisar uma vez com `syncUnreadable('leads')`.
- **RLD-43** — Lista com chips "Meus" (padrão) e "Todos" e filtro de status.
  Cada linha mostra:
  - quando chegou (`dd/mm HH:mm`);
  - nome;
  - chip "Qualificado" se `formQualified`;
  - faixa;
  - avatar do responsável;
  - status;
  - selo do aviso (RLD-45);
  - "possível repetido" (RLD-46).
- **RLD-44** — Detalhe (modal), que também abre por `?lead=<id>` na URL
  depois do login (link do botão do WhatsApp). Mostra:
  - contato: e-mail como texto; telefone com link `https://wa.me/<phoneE164>`,
    só se `phoneE164` tiver só dígitos;
  - respostas;
  - origem: UTMs, ids de campanha, `landingPath` como **texto**;
  - responsável (select com os CEOs ativos);
  - status;
  - nota (até 1000 caracteres).

  Gravar faz `updateDoc` só de `status`, `statusNote`, `assignedTo`,
  `statusUpdatedBy` (uid) e `statusUpdatedAt` (`serverTimestamp()`), num
  helper novo `leadUpdate(id, patch)`. **Não** usa `fbWrite`.
- **RLD-45** — Selo "aviso não saiu" quando `notify.status` é `failed`,
  `partial`, `capped` ou `no_recipients`, com o texto do motivo no `title`.
  É a rede de segurança do MVP para aviso que falhou.
- **RLD-46** — "Possível repetido": outro lead **carregado** com o mesmo
  `contact.phoneE164` ou o mesmo `contact.email` (não nulos). Cálculo no
  navegador, sem nada no servidor.
- **RLD-47** — **Todo** texto de lead passa por `escHtml` ou `textContent`.
  - Nenhum dado de lead entra em atributo de evento (`onclick` e afins): usar
    `data-lead-id="${escHtml(id)}"` e ler `this.dataset.leadId`.
  - Links só com `hsSafeUrl` + `escHtml` + `rel="noopener noreferrer"`.

- **RLD-48** — **"Enviar para o Kanban"** (decisão do usuário, 2026-12-17).
  Cada lead, na linha e no detalhe, ganha o botão **"Enviar para o Kanban"**,
  só para CEO. Ele abre o modal de nova oportunidade do Kanban Comercial
  (RC-03), **sem nenhum dado pessoal**:
  - Vêm preenchidos só dados que não identificam a pessoa: etapa **Lead**,
    responsável = `assignedTo` do lead (se for um membro ativo; senão, quem
    está logado), origem **Meta Ads** e o vínculo `leadId`.
  - **Nunca** vêm do lead: nome, e-mail, telefone, faixa de faturamento,
    respostas, UTMs, empresa. `company`, `contactName`, `contactInfo`, `notes`
    e `nextStep` começam vazios; o CEO digita o que quiser que a equipe veja.
    `company` continua obrigatória (RC-04).
  - Nada do lead é lido para preencher o modal além de `id` e `assignedTo`.
- **RLD-49** — **Vínculo opaco.** O cartão guarda `leadId` (o id do lead,
  `^brf_[A-Za-z0-9_-]{1,57}$`, ou `null`). É só um identificador sem
  informação pessoal; quem não é CEO não consegue abrir o lead por ele
  (RLD-60). O id do cartão é determinístico: `ld_<leadId>` (máx. 64
  caracteres, casa com o padrão de `dealId`). O limite de 57 após `brf_` deixa espaço para o prefixo `ld_` nas regras existentes.
  - A tela de edição do Kanban **preserva** `leadId` ao salvar (`cmReadDeal` e
    o formulário não podem descartá-lo) e **nunca** o mostra.
  - A equipe vê o cartão normalmente e não vê o vínculo.
- **RLD-50** — **Sem duplicar.** Se já existe cartão com id `ld_<leadId>` entre
  as oportunidades carregadas, o botão vira **"Já no Kanban"** (desligado) e o
  clique só avisa "Este lead já está no Kanban Comercial." O botão é
  desligado durante a gravação, para duplo clique não gravar duas vezes.
  Excluir o cartão libera o envio de novo. A checagem é local (o CEO carrega
  todos os cartões); duas pessoas enviando o mesmo lead no mesmo segundo é
  caso aceito (último grava).
- **RLD-51** — **O lead não é alterado.** O envio não grava nada em
  `fluxo_leads` (as regras só permitem os campos de status, RLD-60) e não muda
  o status. A aba Leads mostra o selo "No Kanban" calculado no navegador a
  partir dos cartões, no mesmo estilo do RLD-46.
- **RLD-52** — **Contrato e regras.**
  - `DealSource` ganha `meta_ads` ("Meta Ads"); a lista de origens do Kanban
    (`CM_SOURCES`) e o leitor tolerante aceitam o novo valor.
  - `Deal` ganha o campo opcional `leadId` (string `^brf_…$` ou `null`;
    ausente = `null`). Contrato sobe para 1.7.0, só com acréscimos.
  - **Nenhuma mudança em `firestore.rules`**: `fluxo_deals` já aceita qualquer
    membro ativo (K1) e o conteúdo vai no JSON de `data`.
  - Todo texto continua por `escHtml`/`textContent` (RLD-47).

- **RLD-53** — **Excluir lead.** Botão "Excluir lead" só no detalhe do lead
  (não na lista), só CEO, com confirmação ("Excluir este lead? Não dá para
  desfazer."). Apaga `fluxo_leads/{leadId}`; as regras já permitem (RLD-60).
  Não apaga o cartão do Kanban (sem dado pessoal), o rastreio (vence em 90
  dias, RLD-75) nem as cópias de backup (14 dias).

- **RLD-54** — **Sem campo de status na tela** (decisão do usuário,
  2026-12-18): não conversava com o Kanban. Saem o select do detalhe, o filtro
  e o texto na linha (substitui o que o RLD-43 e o RLD-44 dizem sobre status).
  O número no menu passa a contar os meus leads sem cartão no Kanban. O campo
  `status` continua no documento (as regras exigem) e é regravado como está.

### 2.4 Regras do Firestore

- **RLD-60** — `fluxo_leads/{leadId}`:
  - `get` só para `isCeo()`;
  - `list` só para `isCeo()` com `request.query.limit <= 200`;
  - `create: if false`: só a função grava, e o Admin SDK ignora as regras;
  - `delete` só para `isCeo()`;
  - `update` só para `isCeo()`, e só se:
    - `affectedKeys()` contém apenas `status`, `statusNote`, `assignedTo`,
      `statusUpdatedBy` e `statusUpdatedAt`;
    - `status` está no enum;
    - `statusNote` é texto com até 1000 caracteres;
    - `assignedTo` é `null` ou casa com o padrão de `personId`;
    - `statusUpdatedBy == request.auth.uid`;
    - `statusUpdatedAt == request.time`.
- **RLD-61** — `fluxo_lead_tracking` e `fluxo_lead_meta`: nenhum acesso pelo
  app. Basta o deny-all do fim do arquivo; os testes confirmam.

### 2.5 Retenção e LGPD

- **RLD-70** — `retainUntil = receivedAt + 365 dias`, gravado na criação, com
  política de **TTL** do Firestore em `fluxo_leads.retainUntil`.
  - **[Fato]** O TTL apaga em até 24 h depois do vencimento e conta como
    exclusão cobrada ([ttl](https://firebase.google.com/docs/firestore/ttl)).
  - UTMs e ids de campanha ficam no lead pelos mesmos 12 meses.
- **RLD-71** — `fbclid` só é guardado se `STORE_FBCLID=true` (decisão 5,
  §8). Nesse caso vai para `fluxo_lead_tracking/{leadId}`:
  - campos `fbclid`, `fbc = fb.1.<ms de submittedAt ou receivedAt>.<fbclid>`
    (**[Fato]**, [fbp-and-fbc](https://developers.facebook.com/documentation/ads-commerce/conversions-api/parameters/fbp-and-fbc))
    e `expireAt = receivedAt + 90 dias`;
  - TTL em `fluxo_lead_tracking.expireAt`;
  - o app nunca lê.

  **Ligado no lançamento** (Q1 respondida em 2026-12-10: CAPI no plano até
  março de 2027). Com `STORE_FBCLID=false`, o `fbclid` é descartado na
  entrada.
- **RLD-72** — Descartados na entrada, sem uso no MVP: `referrer`, `gclid`
  e a query string de `landing_url`. Da `landing_url` ficam só o caminho
  (`landingPath`, até 300 caracteres) e os ids de campanha lidos de
  `campaign_id`, `adset_id` e `ad_id` (só dígitos, até 32).
- **RLD-73** — `fluxo_lead_meta/day_*` e `hour_*` têm `expireAt = +7 dias`,
  com TTL. O documento `rotation` não expira.
- **RLD-74** — O formulário do BRForms ganha um aviso de privacidade (quem
  recebe os dados e para quê). Isso é tarefa do usuário na LD1, fora do
  código.

- **RLD-75** — **Expurgo no VPS, no lugar do TTL** (o TTL é cobrado e o plano é
  o gratuito). Uma vez por dia, dentro do contêiner do serviço (mesma
  credencial `leads-ingest`), apaga **só** documentos com o campo de validade
  vencido: `fluxo_leads.retainUntil`, `fluxo_lead_tracking.expireAt` e
  `fluxo_lead_meta.expireAt`. Documento sem o campo, ou com valor que não seja
  data, nunca é apagado (ex.: `rotation`). Tem modo ensaio (`--dry-run`, só
  conta). O log traz só quantidades, sem id nem dado pessoal. Os cartões do
  Kanban não são tocados. Cópias antigas do backup somem em 14 dias.

### 2.6 Endurecimento do front antes de receber dados de fora (XSS)

- **RLD-80** — Nenhum campo de dado entra cru em HTML. A spec pedia 2
  pontos; a varredura da LD3, os E2E e a revisão independente acharam mais.
  Feito em 2026-12-10:
  - `escHtml` em: horário da tarefa na linha do tempo da CEO View (`subTxt`)
    e na Dashboard (`.dt-time`); texto de prazo (`due.text`, aba Tarefas e
    Kanban); cabeçalho da reunião do cliente (`when`); horário dos blocos da
    Rotina; duração da tarefa no relatório.
  - Link do Meet no popup da Agenda Mensal: `hsSafeUrl` (só `http(s)`) +
    `escHtml` + `rel="noopener noreferrer"`. Antes aceitava qualquer valor,
    inclusive `javascript:`.
  - `hsFmtLong` e `hsFmtDate` só formatam texto que começa com
    `AAAA-MM-DD`; o resto vira "—". Cobre datas de reunião, contrato,
    pagamento e contato de CS.
  - Prioridade da tarefa só vira classe CSS com valor conhecido (`prioCls`).
  - `toggleTaskGroup` lê o id de `this.dataset.groupId`, não de texto dentro
    do handler.
- **RLD-81** — Validar ids na leitura das listas guardadas, no listener do
  banco e no cache do `localStorage`:
  - tarefas, reuniões, clientes e as listas do cliente (`contracts`,
    `documents`, `payments`, `csContacts`, `meetings`): o id precisa ser
    **número finito** (vai sem aspas em `onclick="f(${id})"`);
  - blocos da rotina: texto que case com `^[A-Za-z0-9_-]{1,64}$`;
  - item fora disso é descartado; o resto da lista aparece. Aviso único por
    tipo de dado (toast) e log `unsafe-id` só com a contagem;
  - **efeito colateral aceito:** na próxima gravação do documento inteiro, o
    item descartado sai do banco;
  - motivo: há 27+ handlers `onclick="...(${x.id})"`, e `escHtml` **não**
    protege dentro de atributo de evento;
  - critério de aceite cumprido: o validador sobre os backups locais (3
    cópias completas de 16 e 18/11 e as tarefas de 10/12; 306 itens)
    descarta **0**.
- **RLD-82** — E2E de injeção em `tests/e2e/xss.spec.ts` (XE01–XE04 e
  XE02b): `<img src=x onerror="window.__xss=1">` e `'-alert(1)-'` em
  horários, datas, rotina, prioridade e ids; exige `window.__xss`
  indefinido e nenhum `dialog`. O XE02b foi conferido falhando com o
  `hsFmtDate` antigo.

### 2.7 Infraestrutura e operação

- **RLD-90** — Plano **Blaze** com:
  - orçamento mensal e alertas por e-mail em **R$ 20** e **R$ 50**;
  - **teto de gasto** em Cloud Functions for Firebase.

  **[Fato]** O teto pausa só as Functions, com atraso de minutos; o
  Firestore fica sem teto ([spend-caps](https://firebase.google.com/docs/projects/billing/spend-caps)).
- **RLD-91** — **Backup agendado diário** do banco `(default)`.
  - Retenção de 14 dias.
  - Uma **restauração de teste** num banco temporário, apagado depois.
  - Feito **antes** de ligar a integração; fecha o S2.
  - **[Fato]** Exige o Blaze ([backups](https://firebase.google.com/docs/firestore/backups)).
- **RLD-92** — Função em `southamerica-east1` (mesma região do banco), com:
  - `maxInstances: 2`, `concurrency: 8`, `minInstances: 0` (decisão D8: Node é
    I/O-bound; `concurrency: 1` deixava 2 conexões lentas ocupar a função);
  - `timeoutSeconds: 15`, `memory: 512MiB`;
  - conta de serviço dedicada `leads-ingest@fluxo-app-59174.iam.gserviceaccount.com`,
    só com `roles/datastore.user` no projeto e acesso aos secrets da função.

  Nenhuma chave de conta de serviço é exportada.
- **RLD-93** — Secrets no Secret Manager, gravados **pelo usuário** com
  `firebase functions:secrets:set`. Nunca no chat, no repositório ou em
  `.env` versionado:
  - `BRFORMS_TOKEN_CURRENT`
  - `BRFORMS_TOKEN_NEXT`
  - `WHATSAPP_TOKEN` (system user só com `whatsapp_business_messaging` no WABA)
  - `ALERT_RECIPIENTS` (JSON `{ "<personId>": "<telefone só dígitos com 55>" }`)
- **RLD-94** — Parâmetros não secretos (`defineString`/`defineInt`):
  - `ALLOWED_FORM_IDS`, `QUALIFY_RULES`, `FIELD_MAP`
  - `LEAD_OWNERS`
  - `ALERT_ALL_MAX_PER_DAY` (10), `ALERT_MAX_PER_HOUR` (20)
  - `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME`, `GRAPH_API_VERSION`
  - `STORE_FBCLID` (true no lançamento, Q1)
  - `LEAD_OWNERS` em produção: `Bruno,Julia,Xavier,Rose`, nessa ordem (Q2)
- **RLD-96** — **Implantação alternativa em VPS (ADR-0004), vale enquanto o
  Blaze não estiver ativo.** O mesmo código roda como serviço Node
  (`functions/src/server.ts`) em um stack Docker Swarm atrás do Traefik
  existente. O proxy encaminha `leads.somosvra.com.br/brforms` por HTTPS e
  não pode registrar a query string. O RLD-90 passa a usar a cota gratuita
  do Firestore, sem Blaze nem orçamento. Para o RLD-92, uma réplica escuta
  em `0.0.0.0:8787` dentro do contêiner, sem portas publicadas, com até 8
  requisições simultâneas e corpo ≤ 16 KB. Para RLD-93/94, os Docker secrets
  externos `leads_env` e `leads_sa_key` fornecem as variáveis com os mesmos
  nomes e a chave da conta de serviço, respectivamente.
  O RLD-91 vira exportação diária por leitura
  com retenção de 14 dias e restauração de teste; o TTL (RLD-70–73) é
  confirmado na LD8 e, se não valer no plano gratuito, um job diário apaga os
  vencidos. Modelos de implantação ficam em `deploy/vps/`, sem segredos.

- **RLD-95** — Limpeza das imagens de deploy com
  `firebase functions:artifacts:setpolicy` (padrão: 1 dia).

### 2.8 Não funcionais

- **RNF-01** — Custo de infra esperado: US$ 0 de uso nos três volumes (100,
  1.000 e 10.000 leads/mês), dentro das cotas grátis do Blaze, mais o
  armazenamento do backup (centavos; **[Não confirmado]** o preço). O custo
  do WhatsApp está na §9.
- **RNF-02** — Dependências da função: só `firebase-admin` e
  `firebase-functions`, com versão exata e `package-lock.json`. É exceção à
  regra 6 do `AGENTS.md`, registrada no ADR-0003. O front continua sem npm.
- **RNF-03** — Todo teste roda no projeto `demo-fluxo`, com os emuladores.
  O WhatsApp é sempre simulado nos testes: nenhuma chamada de rede de verdade.
- **RNF-04** — Texto de interface em pt-BR; código em inglês.

## 3. Design técnico

### 3.1 Fluxo

```
Anúncio Meta  ──(URL com utm_* + campaign_id={{campaign.id}} adset_id={{adset.id}} ad_id={{ad.id}})
     │
BRForms ── Pixel + CAPI "Lead" (do próprio BRForms) ──► Meta
     │  POST JSON  …/brformsWebhook?token=•••   (10 s; 2 tentativas seguidas; depois de hora em hora)
     ▼
Cloud Function brformsWebhook (southamerica-east1, SA leads-ingest)
  1. método/caminho → 404 · token (2 slots, tempo constante) → 404
  2. ≤ 16 KB → 413 · JSON + schema → 400 · form na lista → 404 · submission.id → 400
  3. montar Lead campo a campo (mapeamento, telefone, e-mail, datas, atribuição)
  4. transação: lead existe? → 204 · donos ativos · rodízio · contadores dia/hora
                create(lead) [+ create(tracking) se STORE_FBCLID]
  5. qualificado e abaixo do teto → template para all|owner (3 s, 1 nova tentativa)
  6. update(lead.notify) · log sem dado pessoal · 204
     ▼
Firestore: fluxo_leads (TTL 12 meses) · fluxo_lead_tracking (TTL 90 dias) · fluxo_lead_meta
     │ onSnapshot(orderBy receivedAt desc, limit 100), só CEO
     ▼
Aba Leads: Meus/Todos · status · responsável · nota · selo do aviso · possível repetido · ?lead=<id>
```

### 3.2 Estrutura de arquivos nova

```
functions/
  package.json           # firebase-admin e firebase-functions com versão exata; engines.node
  package-lock.json
  tsconfig.json          # strict
  src/index.ts           # export brformsWebhook = onRequest({...}, handler)
  src/handler.ts         # handleBrforms(req, deps): só orquestra (auth → validação → caso de uso)
  src/payload.ts         # parse e validação do BRForms (função pura)
  src/lead.ts            # buildLead: mapeamento, telefone, e-mail, datas, atribuição (pura)
  src/sanitize.ts        # firstName, revenueRange para o template (pura)
  src/ingest.ts          # transação: idempotência, rodízio, contadores, create
  src/notify.ts          # decide all|owner|capped e envia (fetch injetável)
  src/log.ts             # log estruturado sem dado pessoal
  test/*.test.ts         # vitest; puras sem emulador, ingest/handler com o emulador do Firestore
tests/fixtures/brforms/  # payloads de exemplo (fictícios); o real capturado na LD1 entra aqui
firestore.indexes.json   # fieldOverrides com TTL (retainUntil, expireAt) — conferir suporte do CLI na LD5
```

`firebase.json` ganha `functions` (source `functions`, runtime Node
suportado mais novo, conferido na LD5), `firestore.indexes` e o emulador de
Functions na porta 5001. O CI roda `tsc` e os testes da função.

### 3.3 Normalização

- **Telefone** (`phoneE164`): tirar tudo que não é dígito.
  - 10 ou 11 dígitos: prefixar `55`.
  - 12 ou 13 dígitos começando com `55`: manter.
  - Qualquer outro caso: `null`.
  - `phoneRaw` guarda o texto original, até 40 caracteres.
- **E-mail**: tirar espaços das pontas e pôr em minúsculas; até 254
  caracteres e com o formato `^[^\s@]+@[^\s@]+\.[^\s@]+$`. Fora disso, `null`
  (o original continua em `answers`).
- **Textos**: remover caracteres de controle e de direção bidi
  (`U+200E`, `U+200F`, `U+202A`–`U+202E`, `U+2066`–`U+2069`) antes de gravar.
  Isso não substitui o escape na saída (RLD-47).

### 3.4 Pontos de mudança no `public/index.html`

| Onde (procure por) | Mudança |
|---|---|
| `const subTxt = dashSub(t)` | `escHtml` no texto montado (RLD-80) |
| `const when = hsFmtLong(m.date)` | `escHtml(when)` na saída (RLD-80) |
| `const isObjectList` / `parseStored` | ids seguros na leitura (RLD-81) |
| `data-page="clientweek"` | novo item `data-page="leads"` logo depois dele, só para CEO (RLD-40) |
| `id="page-comercial"` | nova `<div class="page" id="page-leads">` |
| `function syncFromFirebase` (ou onde os listeners nascem) | listener de `fluxo_leads` só para CEO (RLD-41) |
| `function showPage` | `renderLeads()` ao abrir |
| inicialização depois do login | abrir `?lead=<id>` (RLD-44) |
| logout (limpeza) | zerar os leads da memória |

### 3.5 Threat model rápido (STRIDE)

Resumo do threat model completo feito pelo agente `threat-modeler` do AISAC
em 2026-12-10. Os IDs são os do relatório.

| Ameaça | Mitigação nesta spec |
|---|---|
| T-019 XSS armazenado vindo do formulário público (crítico) | RLD-47, RLD-42, RLD-80–82; E2E LE04 |
| T-001 Token vaza na URL (painel do BRForms, logs) | RLD-02 (2 slots, rotação), RLD-12 (sem URL no log **da aplicação**); o log de requisições do Cloud Run (`run.googleapis.com/requests`) grava a URL com a query, então, **antes do primeiro POST com o token real (LD8)**, criar filtro de exclusão no sink `_Default` para esse log; rotação a cada 90 dias e quando houver suspeita (runbook §7.4) |
| T-003 Reenvio ou replay sobrescreve o lead | RLD-06 (transação, só cria) |
| T-004 Path traversal no id | RLD-05 (regex antes de montar o caminho); LF16 |
| T-005 Mass assignment | RLD-07 (campo a campo) |
| T-006 / T-024 Ataque de volume, custo e cota | RLD-23 (teto por hora e por dia, sem reaviso em 24 h), RLD-92 (`maxInstances`), RLD-90 (orçamento e teto), RLD-41 (`limit(100)`) |
| T-009 / T-013 Credencial com poder sobre o banco | RLD-92 (conta de serviço dedicada, sem chave exportada), RNF-02 (2 dependências), RLD-91 (backup) |
| T-010 Dado pessoal no log | RLD-12 |
| T-015 / T-016 Membro altera contato ou origem; autoria | RLD-60 (só os campos de status, com autoria e horário do servidor) |
| T-017 Coleta em massa por sessão roubada | RLD-60 (só CEO; `limit <= 200`), retenção RLD-70 |
| T-022 Phishing pelo texto do aviso | RLD-25 (parâmetros limpos, sem telefone, sem e-mail, destinatários fixos); o `{{2}}` leva o texto canônico da faixa que casou na regra, nunca a resposta crua |
| T-026 / T-027 Minimização e retenção | RLD-70–73 |

Riscos aceitos no MVP:

- o Admin SDK ignora as regras, então a validação do que é gravado fica só no
  código da função (ADR-0003);
- todo CEO ativo vê todos os leads;
- não há máquina de estados de status;
- só o último autor fica registrado.

## 4. Modelo de dados

### 4.1 `Lead` — `fluxo_leads/{leadId}`, campos no documento (sem envelope)

| Campo | Tipo | Quem grava | Notas |
|---|---|---|---|
| `schemaVersion` | int (1) | função | |
| `source` | `"brforms"` | função | |
| `formId`, `formTitle` | string ≤ 120 | função | |
| `submissionId` | string (regex RLD-05) | função | id do doc = `brf_` + este |
| `submittedAt` | timestamp \| null | função | `created_at` lido como UTC |
| `submittedAtRaw` | string ≤ 32 | função | |
| `receivedAt` | timestamp | função | `FieldValue.serverTimestamp()` |
| `events` | string[] ≤ 10, cada ≤ 64 | função | |
| `formQualified` | bool | função | RLD-10 |
| `contact` | `{ name ≤ 120, email ≤ 254 \| null, phoneRaw ≤ 40, phoneE164 \| null }` | função | |
| `revenueRange` | string ≤ 80 \| null | função | |
| `answers` | `{ q ≤ 200, a ≤ 2000 }[]` ≤ 40 | função | respostas cruas |
| `mappingOk` | bool | função | RLD-08 |
| `attribution` | `{ utmSource, utmMedium, utmCampaign, utmContent, utmTerm` (≤ 200 \| null)`, campaignId, adsetId, adId` (dígitos ≤ 32 \| null)`, landingPath ≤ 300 \| null, country ≤ 64 \| null }` | função | RLD-72 |
| `assignedTo` | personId \| null | função; CEO muda | RLD-20 |
| `status` | `new` \| `contacted` \| `qualified` \| `disqualified` \| `converted` \| `spam` | função cria `new`; CEO muda | |
| `statusNote` | string ≤ 1000 | função cria `""`; CEO muda | |
| `statusUpdatedBy` | uid \| null | função cria `null`; CEO | |
| `statusUpdatedAt` | timestamp \| null | função cria `null`; CEO | |
| `notify` | `{ status, mode: 'all' \| 'owner' \| null, recipients, okCount, errorCodes: string[] ≤ 5, at }` | função | RLD-26 |
| `retainUntil` | timestamp | função | TTL, RLD-70 |

Rótulos de status na interface:

| Valor | Rótulo |
|---|---|
| `new` | Novo |
| `contacted` | Em contato |
| `qualified` | Qualificado |
| `disqualified` | Desqualificado |
| `converted` | Virou cliente |
| `spam` | Spam |

### 4.2 `LeadTracking` — `fluxo_lead_tracking/{leadId}`

Só existe com `STORE_FBCLID=true`. Campos: `fbclid` (≤ 500), `fbc`,
`expireAt` (TTL de 90 dias). Só a função lê e grava.

### 4.3 `LeadMeta` — `fluxo_lead_meta/{id}`

| Documento | Campos |
|---|---|
| `rotation` | `qualifiedNext` (int), `otherNext` (int), `updatedAt` |
| `day_<AAAA-MM-DD>` | `qualified` (int), `alerts` (int, avisos reservados no dia), `expireAt` |
| `contact_v1_<HMAC>` | `expireAt` (+24 h). Marcador do contato que já gerou aviso (HMAC-SHA256 do telefone normalizado, ou do e-mail na falta dele, com `CONTACT_HMAC_KEY`; 32 bytes aleatórios em base64url sem padding). Chave ausente ou inválida: o lead é gravado e os avisos ficam suspensos |
| `hour_<AAAA-MM-DDTHH>` | `alerts` (int), `expireAt` |

O índice do rodízio é `next % donosAtivos.length`, sempre sobre a lista de
donos ativos do momento.

## 5. Contratos

### 5.1 `POST /brformsWebhook?token=…`

O schema completo está no contrato 1.6.0. O mínimo aceito:

- `events`: array de strings;
- `form`: `{ id: string, title: string }`;
- `submission`:
  - `id` e `created_at`;
  - `answers`: objeto cujas chaves são os textos das perguntas. Strings são
    aceitas como enviadas; `null` vira `""` (pergunta opcional em branco);
    número e booleano viram texto com `String()`. Lista aceita só strings e
    `null`: os `null` são descartados e as strings unidas com `", "`. Lista
    com número (`[3]`) e qualquer outro tipo respondem **400**;
  - `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`,
    `fbclid`, `gclid`, `referrer`, `landing_url` e `country`, todos opcionais
    e anuláveis.

| Resposta | Quando |
|---|---|
| 204 | lead criado, ou já existia |
| 400 | corpo inválido ou `submission.id` fora do padrão |
| 404 | método, caminho, token ou formulário inválidos |
| 413 | corpo acima de 16 KB |
| 503 | falha ao gravar (o BRForms tenta de novo) |

Nenhuma resposta tem corpo.

### 5.2 Documentos

`Lead`, `LeadTracking` e `LeadMeta` no contrato 1.6.0. É uma mudança só
aditiva: os documentos antigos não mudam.

### 5.3 Regras (LD4)

```
function leadStatusOk(s) {
  return s in ['new', 'contacted', 'qualified', 'disqualified', 'converted', 'spam'];
}

match /fluxo_leads/{leadId} {
  allow get: if isCeo();
  allow list: if isCeo() && request.query.limit <= 200;
  allow create: if false;
  allow update: if isCeo()
    && request.resource.data.diff(resource.data).affectedKeys()
         .hasOnly(['status', 'statusNote', 'assignedTo', 'statusUpdatedBy', 'statusUpdatedAt'])
    && request.resource.data.status is string
    && leadStatusOk(request.resource.data.status)
    && request.resource.data.statusNote is string
    && request.resource.data.statusNote.size() <= 1000
    && (request.resource.data.assignedTo == null
        || (request.resource.data.assignedTo is string
            && request.resource.data.assignedTo.matches('^[A-Za-z][A-Za-z0-9_]{0,31}$')))
    && request.resource.data.statusUpdatedBy == request.auth.uid
    && request.resource.data.statusUpdatedAt == request.time;
  allow delete: if isCeo();
}
// fluxo_lead_tracking e fluxo_lead_meta: sem match → deny-all do fim do arquivo.
```

### 5.4 Template do WhatsApp (criado pelo usuário na LD1)

- **Nome**: `novo_lead_qualificado`. **Categoria pedida**: utility. **Idioma**: `pt_BR`.
- **Corpo**: `Novo lead qualificado no Fluxo: {{1}}, faturamento {{2}}. Responsável: {{3}}. Abra o CRM para fazer o primeiro contato.`
- **Botão de URL**: "Abrir no Fluxo" → `https://crm.somosvra.com.br/?lead={{1}}`.

Regras da Meta que valem aqui:

- **[Fato]** O template não pode começar nem terminar com variável
  ([template-review](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-review)).
- **[Inferência]** O botão de URL com sufixo variável é suportado; conferir
  ao criar o template.
- Se a Meta classificar como marketing, aceitar sem reenviar (decisão 3,
  §8). **[Fato]** Insistir gera penalidades
  ([template-categorization](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-categorization)).

## 6. Edge cases

| Caso | Comportamento |
|---|---|
| Mesmo POST duas vezes, ou reenvio manual no BRForms | 1 lead, 1 aviso (RLD-06) |
| BRForms reenvia depois que o time já mudou o status | Nada muda (RLD-06) |
| Pergunta renomeada no BRForms | Lead gravado com `mappingOk: false`; o nome some do aviso ("Sem nome"); sem a pergunta de faturamento o lead não qualifica; ajustar `FIELD_MAP` e `QUALIFY_RULES` |
| Faixas de faturamento do formulário se sobrepõem (hoje 20–50, 40–80 e 50–100) | Quem escolhe a faixa 20–50 não qualifica; sugerido arrumar o formulário para faixas sem sobreposição |
| Nome com link, número ou quebra de linha | `{{1}}` só com as letras do começo (RLD-25) |
| Telefone sem DDD ou estrangeiro | `phoneE164: null`; sem link do WhatsApp na tela |
| `created_at` em outro formato | `submittedAt: null`, texto em `submittedAtRaw` |
| 11º qualificado do dia | Aviso só para o responsável |
| 21º aviso na mesma hora | `capped`, sem aviso; selo no CRM |
| CEO desativado em `fluxo_users` | Sai do rodízio e dos avisos no lead seguinte; os leads dele continuam atribuídos (reatribuir pelo CRM) |
| WhatsApp fora do ar | 1 nova tentativa; depois `failed` e selo no CRM; o lead está salvo |
| Meta recategoriza o template para marketing | Continua enviando; custo da §9, coluna marketing |
| Equipe (staff) tenta abrir `?lead=` | Item escondido e regras negam; a página abre normalmente sem o modal |
| Mais de 100 leads | Só os 100 mais recentes na tela (a paginação fica para a fase 2) |
| Leitura de lead com id ou status fora do padrão | Descartado com aviso (RLD-42) |

## 7. Plano de testes

### 7.1 Regras — `tests/rules/` (Firestore Emulator, `assertDenied` estrito)

| Caso | Cenário | Esperado |
|---|---|---|
| LR01 | anônimo `get`/`list` em `fluxo_leads` | nega |
| LR02 | `staff` ativo `get`/`list`/`update` | nega |
| LR03 | CEO inativo e logado sem perfil | nega |
| LR04 | CEO `get`; `list` com `limit(200)` | permite |
| LR05 | CEO `list` sem `limit` ou com `limit(201)` | nega |
| LR06 | qualquer um `create` (mesmo documento perfeito) | nega |
| LR07 | CEO `updateDoc` só de status, nota, responsável e autoria válidos | permite |
| LR08 | update que muda `contact`, `attribution`, `notify`, `receivedAt`, `retainUntil` ou cria chave nova | nega |
| LR09 | `setDoc` sem merge: (a) omitindo um campo protegido, (b) alterando um campo protegido, (c) preservando todos os protegidos e mudando só campos permitidos | nega, nega, **permite** (no Firestore é um `update`, avaliado pelo diff de `affectedKeys`) |
| LR10 | `status` fora do enum, número ou ausente | nega |
| LR11 | `statusUpdatedBy` de outro uid; `statusUpdatedAt` diferente do horário do servidor | nega |
| LR12 | `statusNote` com 1001 caracteres ou não texto; `assignedTo` `"a b"`, `"<x>"` ou número | nega |
| LR13 | CEO `delete` permite; `staff` nega | conforme |
| LR14 | CEO lê ou grava `fluxo_lead_tracking/x` e `fluxo_lead_meta/rotation` | nega |
| LR15 | subcoleção `fluxo_leads/{id}/x/y` | nega |

### 7.2 Função — `functions/test/` (vitest; emulador do Firestore; `fetch` do WhatsApp simulado)

| Caso | Cenário | Esperado |
|---|---|---|
| LF01 | token errado, ausente ou slot vazio | 404, nada gravado |
| LF02 | token do slot `NEXT` | aceito |
| LF03 | GET ou outro caminho | 404 |
| LF04 | corpo de 17 KB | 413 |
| LF05 | JSON inválido ou sem `submission` | 400 |
| LF06 | `form.id` fora da lista | 404 |
| LF07 | payload de exemplo válido | 204; campos da §4.1; `receivedAt` do servidor; `retainUntil` ≈ +365 d; `status: 'new'` |
| LF08 | mesmo POST 2×, com o status mudado entre os dois | 1 documento, 1 aviso, status preservado |
| LF09 | 4 leads com 3 donos ativos e 1 inativo | rodízio só entre os ativos, qualificados e demais em contadores separados |
| LF10 | qualificado (1º do dia) | 1 envio por dono ativo com telefone; parâmetros limpos; `notify.status: 'sent'`, `mode: 'all'` |
| LF11 | 11º qualificado do dia | só o responsável; `mode: 'owner'` |
| LF12 | 21º aviso na hora | nenhum envio; `capped` |
| LF13 | não qualificado | nenhum envio; `not_qualified`; responsável definido |
| LF14 | WhatsApp responde 500 e depois 200; 400; tempo esgotado | `sent` com nova tentativa; `failed` com código; `failed` |
| LF15 | nome `"Ana\nhttps://x.co pague"`, `"<b>Zé</b>"`, `"   "` | `{{1}}` = `"Ana"`, `"Sem nome"`, `"Sem nome"` |
| LF16 | `submission.id` = `../fluxo_users/x`, `a/b`, `%2F`, 65 caracteres | 400, nada gravado fora de `fluxo_leads` |
| LF17 | payload com `status: 'converted'`, `assignedTo` e campos extras | ignorados |
| LF18 | `STORE_FBCLID` desligado e ligado | sem tracking; com tracking, `fbc` e `expireAt` ≈ +90 d |
| LF19 | `created_at` `"2026-12-10 13:05:00"` e `"10/12/2026"` | timestamp UTC; `null` com o texto cru |
| LF20 | log de todos os casos acima | sem nome, e-mail, telefone, token ou URL |
| LF21 | pergunta de e-mail renomeada | gravado, `mappingOk: false` |
| LF22 | nenhum dono ativo | gravado, `assignedTo: null`, `no_recipients` |
| LF23 | normalização de telefone: `(11) 91234-5678`, `+55 11 91234-5678`, `1234` | `5511912345678`, igual, `null` |
| LF24 | faturamento "Acima de R$ 40 mil até R$ 80 mil.", momento "Já tenho vendas regulares, mas preciso organizar a gestão.", início "Nos próximos 30 dias." | `formQualified: true` |
| LF25 | faturamento "Acima de R$ 20 mil até R$ 50 mil.", "Não sei informar." e "Ainda não tenho faturamento." (resto bom) | `false` nos três |
| LF26 | faturamento bom com momento "Estou estruturando o negócio e ainda não vendo." e, noutro caso, início "Depois de 90 dias." | `false` nos dois |
| LF27 | pergunta de faturamento renomeada, e noutro caso a de momento renomeada (resto bom) | `false` com `mappingOk: false`; `true` (não bloqueia) |
| LF28 | mesmas respostas com acento, maiúsculas, espaço e ponto final diferentes | mesmo resultado |
| LF29 | 101º aviso no dia (`ALERT_MAX_PER_DAY` padrão e configurado) | nenhum envio; `capped` |
| LF30 | mesmo telefone em 2 leads dentro de 24 h (inclusive em paralelo) e depois de expirar | 2º gravado sem aviso, `duplicate_contact`; após 24 h avisa de novo |
| LF31 | lead sem telefone válido, só e-mail | a janela de 24 h usa o HMAC do e-mail |
| LF32 | manifesto da função | concorrência 8, 512 MiB, 15 s, `maxInstances` 2 |

### 7.3 Ponta a ponta — `tests/e2e/leads.spec.ts` e `tests/e2e/xss.spec.ts`

| Caso | Cenário | Esperado |
|---|---|---|
| LE01 | staff logado | sem item "Leads"; `?lead=` não abre modal |
| LE02 | CEO com 3 leads semeados | lista na ordem de `receivedAt`, chip "Meus" ativo, badge certo |
| LE03 | CEO muda status, nota e responsável | grava e persiste depois de recarregar |
| LE04 | lead com `<img src=x onerror=…>` e `'-alert(1)-'` em todos os textos | `window.__xss` indefinido, nenhum `dialog` |
| LE05 | abrir `/?lead=<id>` logado como CEO | modal do lead aberto |
| LE06 | lead com `notify.status: 'failed'` | selo "aviso não saiu" |
| LE07 | dois leads com o mesmo telefone | "possível repetido" nos dois |
| LE08 | lead com id fora do padrão semeado direto | não aparece; aviso de dado ilegível |
| XE01 | tarefa com `time` malicioso na CEO View | vira texto; nada executa |
| XE02 | reunião do cliente com `start`/`end` e data maliciosos | vira texto; chip sem HTML |
| XE02b | datas maliciosas em contrato, pagamento e contato de CS | "—" ou data; nada executa |
| XE03 | bloco de rotina com horário malicioso e outro com id inválido; prioridade com aspas | texto; bloco descartado; nenhum atributo injetado |
| XE04 | tarefa, contato de CS e reunião com id inválido | descartados com log; o resto aparece e abre ao clicar |

### 7.4 Manual e publicação (LD8)

1. Mandar o payload capturado na LD1 (dados fictícios) para a função publicada,
   com o token, por `curl` com `--data-binary @arquivo`. Conferir:
   - o lead no CRM;
   - o aviso nos 4 celulares;
   - o link do botão abrindo o modal.
2. Mandar o mesmo POST de novo: nada novo.
3. Preencher o formulário real com dados do próprio time (com o webhook
   configurado no BRForms) e conferir lead, aviso e UTMs.
4. Runbook de rotação do token:
   1. gerar o novo e gravar em `BRFORMS_TOKEN_NEXT`;
   2. publicar a função;
   3. trocar a URL no BRForms;
   4. mover o novo para `CURRENT`;
   5. esvaziar `NEXT`;
   6. publicar de novo.
5. Runbook de desligamento de um CEO:
   1. `active: false`;
   2. revogar os tokens de sessão;
   3. tirar o número de `ALERT_RECIPIENTS`;
   4. reatribuir os leads dele.

### 7.5 Enviar para o Kanban (LD12) — `tests/e2e/leads.spec.ts`

- **E2E (CEO):** com um lead no emulador, clicar em "Enviar para o Kanban":
  - o modal abre com `company`, `contactName`, `contactInfo`, `notes` e
    `nextStep` **vazios**, etapa Lead, origem Meta Ads e o responsável do lead;
  - nenhum texto do lead (nome, e-mail, telefone, faixa) aparece no modal;
  - salvar sem empresa mostra "Informe o nome da empresa." e não grava;
  - salvar com empresa cria o documento `fluxo_deals/ld_<leadId>` com
    `source: "meta_ads"` e `leadId`, e o **JSON gravado não contém** nome,
    e-mail nem telefone do lead (busca por substring, com valores únicos);
  - o cartão aparece na coluna Lead; o lead continua intacto em `fluxo_leads`.
- **Sem duplicar:** depois do envio o botão fica "Já no Kanban" e o clique não
  cria outro cartão; excluir o cartão libera o botão.
- **Equipe (não CEO):** não vê a aba Leads nem o botão; vê o cartão no Kanban
  sem qualquer dado do lead; editar e salvar o cartão **preserva** `leadId`.
- **Leitor:** cartão antigo (sem `leadId`) segue abrindo; `leadId` fora do
  padrão é descartado como `null`; `source` desconhecido continua virando vazio.
- **Limite do vínculo:** 57 caracteres após `brf_` são aceitos; 58 ou mais viram `null` no leitor, pois `ld_<leadId>` deve caber em 64 caracteres.
- **Contrato:** `DealSource` com `meta_ads` e `Deal.leadId` opcional (1.7.0).
- **Regras:** nenhum teste novo, porque `firestore.rules` não muda (os testes
  atuais de `fluxo_deals` seguem passando).

## 8. Decisões do usuário (2026-12-10) e padrões adotados

| # | Pergunta | Decisão |
|---|---|---|
| D1 | Recebedor | **Opção A**: Cloud Functions no plano Blaze (ADR-0003). Substitui a restrição "nenhum plano pago por enquanto" de 2026-11-16 |
| D2 | Número do WhatsApp | **Chip novo dedicado**, salvo pelo time como "Alertas VRA", com a conversa fixada. Sem coexistência nem provedor |
| D3 | Categoria do template | Pedir **utility uma vez**, sem insistir. Se virar marketing, aceitar até ~1.000 leads/mês e reavaliar acima disso |
| D4 | Quem recebe | Haverá **4 CEOs** (2 novos). Os 4 recebem no MVP, com aceite por escrito de cada um. **Todo lead nasce com responsável.** Acima de ~10 qualificados/dia, avisa só o responsável |
| D5 | `fbclid` | Guardar **só se a etapa de CAPI estiver no plano dos próximos 3 meses**, com **90 dias** de retenção e expurgo automático. UTMs e ids de campanha ficam 12 meses com o lead |
| D6 | Pessoas no Fluxo | **6 pessoas**: 4 CEOs (**Bruno, Júlia, Xavier e Rose**; Xavier e Rose são novos) e 2 na equipe (**Vinicius e Luiza**). Leads e avisos **só para os 4 CEOs**. Xavier e Rose ganham o papel `ceo` no app inteiro (CEO View, aprovação de Social Media, "Excluir" na Semana do Cliente), como os outros CEOs — confirmado pelo usuário |
| D7 | Quem é qualificado | **A função decide** pelas respostas (o BRForms não manda o evento da regra no webhook). Corte: **faturamento a partir de R$ 40 mil**, momento e início sem as respostas fracas. "Não sei informar" e "Prefiro conversar" não qualificam (2026-12-11) |
| D8 | Spam e disponibilidade | Teto diário de avisos (`ALERT_MAX_PER_DAY`, padrão 100), sem reaviso do mesmo contato em 24 h; função com `concurrency: 8`, `memory: 512MiB`, `timeoutSeconds: 15`. Recomendação da revisão de ameaças, aprovada pelo usuário (2026-12-11) |

Padrões adotados pelo manager (o usuário pode mudar):

- **P1 — Responsável por rodízio** entre os CEOs, decidido na chegada do lead.
  O usuário citou "rodízio ou quem pegar primeiro". "Quem pegar primeiro" não
  cumpre "nasce com responsável", então ficou o rodízio. No CRM, qualquer
  CEO reatribui.
- **P2 — A troca para "só o responsável" é automática por dia**: do 11º
  qualificado em diante, no fuso de São Paulo. Não depende de alguém mudar a
  configuração.
- **P3 — A aba Leads é só para CEOs**, pela minimização (LGPD). Só CEOs são
  donos de lead e recebem aviso. A equipe não vê. Para abrir à equipe, basta
  trocar `isCeo()` por `isMember()` em `get`/`list`/`update` e mostrar o
  item de menu.
- ~~P4~~ — substituído pela resposta da Q1: `STORE_FBCLID=true` no
  lançamento.
- **P5** — Leads não qualificados também entram no rodízio, com contador
  próprio, para nenhum lead ficar "de ninguém".

Respondidas pelo usuário em 2026-12-10:

- **Q1** — Sim: a CAPI (LD14) entra no plano até março de 2027. `fbclid`
  guardado desde o lançamento, com 90 dias e expurgo automático (RLD-71).
- **Q2** — Rodízio `LEAD_OWNERS = Bruno, Julia, Xavier, Rose`, nessa ordem.
  Contas e perfis de Xavier (`personId` `Xavier`, `routine_Xavier`) e Rose
  (`Rose`, `routine_Rose`), papel `ceo`, na LD1 pelo
  `docs/how-to/adicionar-pessoa.md`. Os telefones o usuário grava direto em
  `ALERT_RECIPIENTS` (secret), fora do repositório.
- **Q3** — `{{site_source_name}}` e `{{placement}}` não foram confirmados em
  fonte oficial. Com o anúncio no ar, um clique real com envio de teste; se
  vierem vazios no payload, sair do anúncio e ficar só com os ids
  (`campaign_id`, `adset_id`, `ad_id`).

## 9. Custo do WhatsApp (só qualificados, 20% de qualificação, 4 destinatários)

| | 100 leads | 1.000 leads | 10.000 leads |
|---|---|---|---|
| Mensagens/mês (sem a troca automática do RLD-22) | 80 | 800 | 8.000 |
| Utility, 0,68 ¢ da doc da Meta (moeda presumida US$) | US$ 0,54 | US$ 5,44 | US$ 54,40 |
| Utility, R$ 0,035 (terceiros) | R$ 2,80 | R$ 28 | R$ 280 |
| Marketing, R$ 0,3217 (terceiros; se recategorizado) | R$ 26 | R$ 257 | R$ 2.574 |

- Com 10.000 leads/mês são ~67 qualificados por dia. Pelo RLD-22, os 10
  primeiros vão para 4 pessoas e o resto só para o responsável: ~97
  mensagens/dia, contra ~267. Isso corta ~64% da última coluna.
- **[Não confirmado]** O valor oficial em BRL (CSV/PDF da
  [tabela](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
  não abriu). Conferir antes da LD8.
- **[Fato]** Desde 2026-10-01, utility dentro da janela de 24 h também é
  cobrada. A página comercial em pt-BR ainda diz o contrário.

## 10. Fase 2 (depois de 1 semana em uso; detalhar a spec antes)

- **LD10** — Reenvio de aviso:
  - cron a cada 10 min para `notify.status in ['failed','partial']`, até 5
    tentativas;
  - webhook de status da Meta (`statuses: failed`), com verificação
    `hub.verify_token` e `X-Hub-Signature-256`;
  - resumo diário em dia útil **só se houver pendência**.
- **LD11** — `fluxo_lead_keys/{hmac}`:
  - HMAC-SHA256 do telefone ou e-mail normalizado, com segredo no Secret
    Manager e `keyVersion`;
  - mesma retenção do lead;
  - detecção de repetido no servidor.
- **LD12** — "Enviar para o Kanban": RLD-48 a RLD-52 (botão manual na aba
  Leads; cartão sem dado pessoal; `source: meta_ads` e `leadId` no contrato
  1.7.0; sem mudar `firestore.rules`). Plano de testes na §7.5 abaixo.
- **LD13** — Paginação da aba Leads além de 100 e filtro por status no
  servidor (índice composto `status` + `receivedAt`).
- **LD14** — CAPI: evento `QualifiedLead` quando o CEO marca `qualified`.
  Leva `fbc` do tracking, `em`/`ph` com SHA-256, `action_source: website`,
  `event_source_url` e `event_id` único, dentro de 7 dias do evento
  (**[Fato]**). **Não** reenviar `Lead`, que o BRForms já manda.

## 11. Interfaces congeladas

- Função: `brformsWebhook`, região `southamerica-east1`. Caso de uso
  testável: `handleBrforms(req, deps)`.
- Coleções: `fluxo_leads`, `fluxo_lead_tracking` e `fluxo_lead_meta`. Id do
  lead: `brf_<submission.id>`.
- Enum de status e enum de `notify.status`: §4.1 e RLD-26.
- Front:
  - `data-page="leads"`, `data-testid="nav-leads"` e `#page-leads`;
  - linhas `[data-testid="lead-row"][data-lead-id]`;
  - selo `[data-testid="lead-notify-warning"]` e repetido
    `[data-testid="lead-dup"]`;
  - modal `#leadModal` com `#leadStatus`, `#leadAssignee`, `#leadNote` e
    `#leadSave`;
  - chips `[data-testid="leads-mine"]` e `[data-testid="leads-all"]`;
  - badge `[data-testid="nav-leads-badge"]`.
- Fixture: `tests/fixtures/brforms/sample.json` (fictício).
