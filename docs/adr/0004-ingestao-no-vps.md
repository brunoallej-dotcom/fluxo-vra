# ADR-0004 — Receber os leads num serviço Node no VPS, sem Blaze

- **Status**: accepted (decisão do usuário em 2026-12-17)
- **Data**: 2026-12-17
- **Spec**: [docs/specs/leads-meta.md](../specs/leads-meta.md) (RLD-96)
- **Relaciona-se com**: [ADR-0003](0003-cloud-functions-blaze-webhook.md). Não o
  revoga: o código da função continua pronto para voltar ao Blaze.

## Contexto

O ADR-0003 escolheu Cloud Functions no plano Blaze. Em 2026-12-17 o Blaze segue
bloqueado: a criação da conta de faturamento do Google falha (`OR_BACR2_59`) e
as contas existentes estão encerradas à espera de um pré-pagamento. O usuário
tem um **VPS na Hostinger** com Docker Swarm. O Traefik já ocupa as portas
80 e 443 e atende outros serviços, inclusive o n8n.

O Firestore aceita gravação por fora no plano gratuito (20 mil gravações por
dia, sem cartão). O que exige o Blaze é a **Cloud Function** (e o Cloud Run), o
backup agendado do banco e, a confirmar, o TTL.

## Decisão

Rodar o **mesmo código** (`functions/src`, com o `handleBrforms` independente de
framework) em um stack Docker Swarm no VPS. Uma réplica do serviço
`node:http` escuta em `0.0.0.0:8787` dentro do contêiner, sem publicar portas
no host. O Traefik existente encaminha apenas `leads.somosvra.com.br/brforms`
por HTTPS na rede `automacaotrafegopagoredeinterna`. O token continua
obrigatório, inclusive dentro da rede compartilhada. O Admin SDK grava no
Firestore. O n8n não recebe nem grava leads. Os demais stacks ficam intactos.

Guarda-corpos que **mudam** em relação ao ADR-0003:

- **Credencial.** O Docker secret externo `leads_sa_key` é montado em
  `/run/secrets/leads_sa_key`, indicado por `GOOGLE_APPLICATION_CREDENTIALS`
  e legível pelo usuário sem privilégios do contêiner. A conta é `leads-ingest`, só com
  `roles/datastore.user`. Isso **substitui** o "nenhuma chave exportada" do
  ADR-0003 e é o maior risco novo: a chave dá acesso a **todo** o banco. Mitigar
  com VPS endurecido (SSH só por chave, firewall só com 22, 80 e 443,
  atualizações automáticas), rotação da chave a cada 90 dias e alerta de
  uso. Se a política da organização bloquear a criação de chave, parar e
  decidir de novo (alternativa: login dedicado limitado pelas regras).
- **Configuração.** O Docker secret externo `leads_env` fornece as variáveis
  via `ENV_FILE=/run/secrets/leads_env`. Os arquivos de origem dos dois segredos
  ficam fora do repositório, em modo 600, e são apagados após a importação.
- **Backup.** O backup agendado do Firestore exige o Blaze. Substituto: um
  timer do systemd executa a mesma imagem com `docker run --rm` e uma
  credencial separada de leitura, montada em modo somente leitura. A exportação
  diária mantém 14 dias e uma cópia fora do VPS. Uma restauração de teste continua
  obrigatória antes de ligar (RLD-91).
- **TTL.** Se o plano gratuito não aplicar as políticas de TTL, o serviço apaga
  os documentos vencidos por um job diário. Verificar na LD8.
- **Token na URL.** O log de acesso do Traefik não pode gravar a query string.
  Verifique isso antes de usar o token real, sem alterar o proxy compartilhado.
- **Limites.** Corpo de 16 KB cortado durante a leitura, no máximo 8 requisições
  simultâneas, timeouts curtos; os tetos de avisos (RLD-23, D8) continuam.
- **Avisos por WhatsApp** ficam desligados até o usuário configurar a Meta.

## Consequências

- **Positivas**: sem cartão e sem Blaze; reaproveita 59 testes e a revisão de
  segurança já feitos; a regra continua no repositório.
- **Negativas**: o usuário mantém o servidor (atualizações, reinício, espaço
  em disco); a chave com acesso total mora no VPS; sem backup gerenciado; se o
  VPS cair, o BRForms reenvia por um tempo e depois o lead só existe no painel
  dele (mitigação: monitoramento simples e exportação do painel).
- **Plano de volta**: ativar o Blaze, publicar a função existente e desligar o
  serviço. Nenhum dado muda de formato.
