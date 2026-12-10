# ADR-0003 — Cloud Functions 2nd gen no plano Blaze para receber webhooks

- **Status**: accepted
- **Data**: 2026-12-10
- **Spec**: [docs/specs/leads-meta.md](../specs/leads-meta.md)
- **Substitui**: a restrição "nenhum plano pago por enquanto" (decisão do
  usuário em 2026-11-16, registrada no `NOTES.md`)

## Contexto

O Fluxo não tinha backend: o navegador fala direto com o Firestore e as
Security Rules fazem a autorização. Os leads do Meta Ads chegam por webhook do
BRForms. O BRForms faz um POST JSON público, sem assinatura, com token na URL,
espera até 10 s e reenvia de hora em hora. Isso exige um recebedor no
servidor. Dois fatos pesaram, ambos consultados em 2026-12-10:

- Backup agendado, PITR e exportação gerenciada do Firestore **exigem o
  Blaze** ([backups](https://firebase.google.com/docs/firestore/backups),
  [export-import](https://firebase.google.com/docs/firestore/manage-data/export-import)).
  O backup (S2) estava pendente e passa a ser obrigatório antes de entrar
  dado pessoal de terceiros.
- No Spark, a cota de 20 mil gravações por dia é **compartilhada com o app
  inteiro**. Um ataque de volume no webhook derruba o CRM até o dia virar.

Opções avaliadas, com o AISAC (pesquisa oficial e threat model) e uma revisão
externa:

1. **A — Cloud Functions 2nd gen no Blaze**, com Admin SDK. Fica no mesmo
   projeto, no `firebase.json`, nos emuladores e no CI. O Blaze tem teto de
   gasto por serviço só para as Functions
   ([spend-caps](https://firebase.google.com/docs/projects/billing/spend-caps)).
   O Firestore continua sem teto.
2. **B — Cloudflare Worker com chave de conta de serviço.** A chave dá
   leitura e escrita no banco inteiro ignorando as regras; o IAM não limita
   por coleção. Descartada.
3. **B' — Cloudflare Worker autenticado como usuário "robô" do Firebase Auth**,
   gravando pela REST sujeito às regras. É a opção mais segura e grátis, mas:
   - acrescenta um fornecedor, uma senha de robô, um conversor de campos REST
     e um segundo deploy;
   - as regras não validam mapas com chaves dinâmicas;
   - o limite de taxa no plano grátis é fraco (KV com 1.000 gravações/dia);
   - o backup continua exigindo outra credencial poderosa no GitHub Actions.

   Custa cerca de 8 h a mais no MVP.
4. **Apps Script, Make, n8n, Supabase.** Descartados:
   - Apps Script responde com redirecionamento, que o BRForms não segue;
   - Make tem cota grátis pequena;
   - n8n não tem plano grátis na nuvem;
   - Supabase pausa o projeto grátis sem uso.

## Decisão

Opção **A**, com estes guarda-corpos (spec §2.7):

- Plano Blaze com orçamento e alertas em R$ 20 e R$ 50, e teto de gasto nas
  Cloud Functions.
- Backup diário agendado com retenção de 14 dias e uma restauração de teste
  **antes** de ligar a integração.
- Função `brformsWebhook` em `southamerica-east1`, com `maxInstances: 2`,
  `concurrency: 1` e `minInstances: 0`.
- Conta de serviço dedicada `leads-ingest` só com `roles/datastore.user` e
  acesso aos próprios secrets. **Nenhuma chave exportada.**
- Secrets no Secret Manager, gravados pelo usuário.
- Teto de avisos por hora no código, para que um ataque não vire custo de
  WhatsApp.
- `functions/` com só `firebase-admin` e `firebase-functions`, em versão
  exata e com lockfile.
- O front continua sem npm em runtime: a regra 6 do `AGENTS.md` vale para o
  `public/` e ganha esta exceção para o backend.

## Consequências

- **Positivas**:
  - o backup gerenciado resolve o S2 sem credencial fora do Google;
  - um ataque de volume vira centavos de cobrança e não tira o CRM do ar;
  - tudo fica no mesmo projeto, nos mesmos emuladores e no mesmo CI;
  - abre caminho para cron e para outros webhooks (fase 2).
- **Negativas**:
  - exige cartão de crédito;
  - o Firestore e os demais produtos não têm teto rígido; um bug de leitura no
    app, que antes batia no limite, agora é cobrado (os alertas de orçamento
    mitigam);
  - o Admin SDK ignora as Security Rules, então **o que a função grava é
    validado só no código dela**; a função comprometida equivale ao banco
    comprometido (mitigação: duas dependências, sem chave exportada, conta de
    serviço dedicada, revisão de segurança antes da publicação);
  - novo alvo de deploy (`firebase deploy --only functions --project prod`),
    sempre a partir da `main`, com CI verde e confirmação humana, como os
    outros.
- **Custo esperado**: US$ 0 de uso de 100 a 10.000 leads por mês, dentro das
  cotas grátis do Blaze, mais o armazenamento do backup (centavos, preço não
  confirmado). O custo do WhatsApp está na spec, §9.
- **Reversão**: apagar a função e o backup agendado e voltar ao Spark. Os
  leads ficam no banco até o TTL.
