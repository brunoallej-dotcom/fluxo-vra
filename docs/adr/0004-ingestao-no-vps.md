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
tem um **VPS na Hostinger**, onde já roda o n8n.

O Firestore aceita gravação por fora no plano gratuito (20 mil gravações por
dia, sem cartão). O que exige o Blaze é a **Cloud Function** (e o Cloud Run), o
backup agendado do banco e, a confirmar, o TTL.

## Decisão

Rodar o **mesmo código** (`functions/src`, com o `handleBrforms` independente de
framework) como um serviço `node:http` no VPS, atrás do Caddy (HTTPS
automático), gravando no Firestore com o Admin SDK. O n8n não recebe nem grava
leads; fica, no máximo, para avisos numa fase posterior.

Guarda-corpos que **mudam** em relação ao ADR-0003:

- **Credencial.** Sem Secret Manager, o serviço lê uma chave de conta de
  serviço de um arquivo fora do repositório (`GOOGLE_APPLICATION_CREDENTIALS`,
  dono do serviço, modo 600). A conta é `leads-ingest`, só com
  `roles/datastore.user`. Isso **substitui** o "nenhuma chave exportada" do
  ADR-0003 e é o maior risco novo: a chave dá acesso a **todo** o banco. Mitigar
  com VPS endurecido (SSH só por chave, firewall só com 22, 80 e 443,
  atualizações automáticas), rotação da chave a cada 90 dias e alerta de
  uso. Se a política da organização bloquear a criação de chave, parar e
  decidir de novo (alternativa: login dedicado limitado pelas regras).
- **Segredos** em `/etc/fluxo-leads/leads.env` (modo 600), nunca no repositório.
- **Backup.** O backup agendado do Firestore exige o Blaze. Substituto: um
  script no VPS exporta as coleções por leitura (Admin SDK) todo dia, com
  retenção de 14 dias e cópia fora do VPS. Uma restauração de teste continua
  obrigatória antes de ligar (RLD-91).
- **TTL.** Se o plano gratuito não aplicar as políticas de TTL, o serviço apaga
  os documentos vencidos por um job diário. Verificar na LD8.
- **Token na URL.** O log de acesso do Caddy não pode gravar a query string.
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
