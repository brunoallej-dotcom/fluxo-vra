# Comercial integrado ao restante do Fluxo

Decisões do usuário em 2026-12-18. Ordem: A (cliente), B (tarefa), C (funil).
`firestore.rules` **não muda**. Contrato 1.8.0, aditivo: `Deal.clientId`
(inteiro | null) e `Task.dealId` (id de oportunidade | ausente).

Regra geral: as ações A e B acontecem **só quando a pessoa desta sessão**
salva, move ou exclui um cartão, nunca ao receber dados do banco (evita
duplicar entre computadores). Se clientes ou tarefas ainda não carregaram, nada
é criado e um aviso aparece. Leitores preservam `clientId` e `dealId`.

## A. Cartão ganho vira cliente

- **RCI-01** — Ao passar para **Ganho** (arrastar ou salvar), sem `clientId`
  válido: se existe cliente com o mesmo nome (sem acento, caixa e espaços nas
  pontas), grava o `clientId` no cartão e avisa; senão pergunta "Cadastrar esta
  empresa como cliente no Health Score?".
- **RCI-02** — Confirmando, cria o cliente no formato de `hsSaveClient` (nome =
  empresa, demais campos vazios) e grava o `clientId` no cartão. Cancelando,
  nada é criado. Contato do cartão **não** é copiado.

## B. Próximo passo vira tarefa

- **RCI-10** — Cartão aberto (nem ganho nem perdido) com `nextStep` e
  `nextStepDate` tem **uma** tarefa pendente: título `<próximo passo> — <empresa>`,
  data = `nextStepDate`, **responsável sempre `Julia`** (faz o onboarding
  inicial), categoria `Sucesso do Cliente`, prioridade média, `dealId`, e
  `clientId` do cartão se houver.
- **RCI-11** — Mudou texto, data ou empresa: a mesma tarefa pendente muda junto.
- **RCI-12** — Cartão ganho, perdido, excluído, ou sem próximo passo/data:
  a tarefa pendente é removida. Tarefa concluída fica.
- **RCI-13** — Com a tarefa concluída, só nasce outra se o título ou a data
  mudarem.
- **RCI-14** — Cartões antigos só geram tarefa quando forem salvos ou movidos.

- **RCI-15** — **Onboarding** (2026-12-18). Ao passar para **Ganho** (mesmo que
  o cadastro do cliente seja recusado), cria a tarefa `Onboarding — <empresa>`,
  responsável `Julia`, data de hoje, categoria `Sucesso do Cliente`, prioridade
  média, `clientId` se houver e `onboardingDealId` (campo próprio, para o
  RCI-12 não a apagar). Uma só por cartão, inclusive concluída. Se o cartão sai
  de Ganho ou é excluído, a pendente é removida; concluída fica. Contrato 1.9.0:
  `Task.onboardingDealId` opcional.

## C. Funil na CEO View

- **RCI-20** — Bloco "Funil comercial do mês" (só CEO, número da empresa toda,
  mês corrente em America/Sao_Paulo): **leads que chegaram** e **qualificados**
  (`fluxo_leads.receivedAt` no mês, `formQualified`), **em proposta** (cartões
  em `proposal` agora, quantidade e valor) e **ganhos** (cartões `won` com
  `closedAt` no mês, quantidade e valor). Lead excluído não entra. Sem dado
  pessoal no bloco.

## Testes (E2E, projeto `demo-fluxo`)

- A: ganhar e confirmar cria um cliente e liga o cartão; cancelar não cria;
  nome já existente só liga; mover de novo não duplica.
- B: salvar cria uma tarefa da Julia; editar atualiza a mesma; ganhar, perder,
  limpar e excluir removem a pendente; concluída permanece; edição da tarefa
  preserva `dealId`; outra sessão recebendo o cartão não cria tarefa.
- C: números conferem com dados semeados; mês anterior não conta; `staff` não vê.
