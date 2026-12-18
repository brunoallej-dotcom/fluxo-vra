// KE01–KE10: testes escritos antes da tela, contra os emuladores demo-fluxo.
import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, loginInFreshContext } from './support/app.ts';
import { readStoredDoc, resetEmulators, seedAll, seedLead, seedStoredDoc } from './support/emulator.ts';
import { makeClientWithPlan, readTasks, seedClient } from './support/tasks.ts';
import { cm, listDeals, readDeal, todayLocal, normalizeSpaces, type CommercialTestId } from './support/comercial.ts';

const timeout = AUTH_TIMEOUT;
test.use({ actionTimeout: timeout, navigationTimeout: 15_000 });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); });

async function openCommercial(page: Page): Promise<void> {
  await loginAs(page, userByKey('staff'));
  await expect(cm(page, 'nav-comercial')).toBeVisible({ timeout });
  await cm(page, 'nav-comercial').click();
  await expect(cm(page, 'cm-board')).toBeVisible({ timeout });
}
async function createDeal(page: Page, company: string, value?: string, stage?: string): Promise<string> {
  await cm(page, 'cm-new').click();
  await cm(page, 'cm-company').fill(company);
  if (value !== undefined) await cm(page, 'cm-value').fill(value);
  if (stage !== undefined) await cm(page, 'cm-stage').selectOption(stage);
  await cm(page, 'cm-save').click();
  const card = cm(page, 'cm-card').filter({ hasText: company });
  await expect(card).toBeVisible({ timeout });
  const id = await card.getAttribute('data-deal-id');
  expect(id).toBeTruthy();
  return id!;
}
const cardById = (page: Page, id: string) => cm(page, 'cm-card').filter({ visible: true }).and(page.locator(`[data-deal-id="${id}"]`));
async function waitDeal(id: string, predicate: (deal: Awaited<ReturnType<typeof readDeal>>) => boolean): Promise<void> {
  await expect.poll(async () => predicate(await readDeal(id)), { timeout }).toBe(true);
}

test('KE01 equipe vê navegação e sete colunas ordenadas', async ({ page }) => {
  await openCommercial(page);
  const nav = cm(page, 'nav-comercial');
  expect(await nav.evaluate(el => el.previousElementSibling?.textContent?.trim())).toContain('Agenda Mensal');
  await expect(nav).toContainText('Kanban Comercial', { timeout });
  const ids: CommercialTestId[] = ['cm-col-lead', 'cm-col-qualify', 'cm-col-meeting', 'cm-col-proposal', 'cm-col-negotiation', 'cm-col-won', 'cm-col-lost'];
  for (const id of ids) await expect(cm(page, id)).toBeVisible({ timeout });
  const order = await cm(page, 'cm-board').evaluate(el => Array.from(el.querySelectorAll('[data-testid^="cm-col-"]')).map(col => col.getAttribute('data-testid')));
  expect(order).toEqual(ids);
  // O título do topo não possui testid no contrato atual.
  await expect.poll(() => page.evaluate(() => document.querySelector('.topbar')?.textContent ?? ''), { timeout }).toContain('Kanban Comercial');
});

test('KE02 cria oportunidade e confere documento', async ({ page }) => {
  await openCommercial(page);
  const id = await createDeal(page, 'Empresa KE02', '1500');
  await expect(cm(page, 'cm-col-lead').getByTestId('cm-card').filter({ hasText: 'Empresa KE02' })).toBeVisible({ timeout });
  await waitDeal(id, deal => deal?.data.company === 'Empresa KE02');
  const deal = await readDeal(id);
  expect(deal?.updatedBy).toBe(userByKey('staff').uid);
  expect(deal?.data).toMatchObject({ id, company: 'Empresa KE02', stage: 'lead', createdBy: 'Vinicius' });
});

test('KE03 empresa obrigatória impede gravação', async ({ page }) => {
  await openCommercial(page);
  await cm(page, 'cm-new').click();
  await cm(page, 'cm-save').click();
  await expect(cm(page, 'cm-error')).toHaveText('Informe o nome da empresa.', { timeout });
  expect(await listDeals()).toEqual([]);
});

test('KE04 edita etapa para Proposta', async ({ page }) => {
  await openCommercial(page);
  const id = await createDeal(page, 'Empresa KE04');
  await cardById(page, id).click();
  await cm(page, 'cm-stage').selectOption('proposal');
  await cm(page, 'cm-save').click();
  await expect(cm(page, 'cm-col-proposal').getByTestId('cm-card').filter({ hasText: 'Empresa KE04' })).toBeVisible({ timeout });
  await waitDeal(id, deal => deal?.data.stage === 'proposal' && deal.data.stageChangedAt === todayLocal());
});

test('KE05 arrasta Lead para Negociação', async ({ page }) => {
  // As 7 colunas não cabem em 1280 px; Negociação fica fora da tela e o arrasto solta no vazio.
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openCommercial(page);
  const id = await createDeal(page, 'Empresa KE05');
  const card = cardById(page, id);
  const target = cm(page, 'cm-col-negotiation');
  await card.dragTo(target);
  // Sortable pode não reagir ao dragTo; mouse em passos reproduz o gesto físico.
  if ((await readDeal(id))?.data.stage !== 'negotiation') {
    const from = await card.boundingBox();
    const to = await target.boundingBox();
    if (!from || !to) throw new Error('cartão ou coluna sem caixa para arrastar');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 20 });
    await page.mouse.up();
  }
  await waitDeal(id, deal => deal?.data.stage === 'negotiation');
});

test('KE06 empresa com HTML aparece literal sem executar script', async ({ page }) => {
  await openCommercial(page);
  const company = '<img src=x onerror="window.__xss=1">';
  const id = await createDeal(page, company);
  await expect(cardById(page, id)).toContainText(company, { timeout });
  expect(await page.evaluate(() => (window as Window & { __xss?: number }).__xss)).toBeUndefined();
});

test('KE07 outra sessão cria e primeira recebe em tempo real', async ({ page, browser, baseURL }) => {
  await openCommercial(page);
  const second = await loginInFreshContext(browser, baseURL, userByKey('ceo'));
  try {
    await cm(second.page, 'nav-comercial').click();
    await createDeal(second.page, 'Empresa KE07');
    await expect(cm(page, 'cm-card').filter({ hasText: 'Empresa KE07' })).toBeVisible({ timeout });
  } finally { await second.close(); }
});

test('KE08 confirma exclusão e remove documento', async ({ page }) => {
  await openCommercial(page);
  const id = await createDeal(page, 'Empresa KE08');
  await waitDeal(id, deal => deal !== null);
  await cardById(page, id).click();
  page.once('dialog', d => { void d.accept(); });
  await cm(page, 'cm-delete').click();
  await expect(cardById(page, id)).toHaveCount(0, { timeout });
  await waitDeal(id, deal => deal === null);
});

test('KE09 resumo soma abertas e ganhas no mês', async ({ page }) => {
  await openCommercial(page);
  await createDeal(page, 'Aberta KE09 A', '1000');
  await createDeal(page, 'Aberta KE09 B', '2500');
  await createDeal(page, 'Ganha KE09', '700', 'won');
  const currency = (amount: number) => normalizeSpaces(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }).format(amount));
  await expect.poll(async () => normalizeSpaces(await cm(page, 'cm-summary-open').innerText()), { timeout }).toContain(currency(3500));
  await expect(cm(page, 'cm-summary-open')).toContainText('2', { timeout });
  await expect.poll(async () => normalizeSpaces(await cm(page, 'cm-summary-won').innerText()), { timeout }).toContain(currency(700));
  await expect(cm(page, 'cm-summary-won')).toContainText('1', { timeout });
});

test('KE10 perdida com motivo volta a Lead e limpa fechamento', async ({ page }) => {
  await openCommercial(page);
  const id = await createDeal(page, 'Empresa KE10');
  await cardById(page, id).click();
  await cm(page, 'cm-stage').selectOption('lost');
  await cm(page, 'cm-lost-reason').fill('Sem orçamento');
  await cm(page, 'cm-save').click();
  await waitDeal(id, deal => deal?.data.stage === 'lost' && deal.data.closedAt === todayLocal() && deal.data.lostReason === 'Sem orçamento');
  await cardById(page, id).click();
  await cm(page, 'cm-stage').selectOption('lead');
  await cm(page, 'cm-save').click();
  await waitDeal(id, deal => deal?.data.stage === 'lead' && deal.data.closedAt === null && deal.data.lostReason === '');
});

async function openIntegratedBoard(page: Page) {
  await openCommercial(page);
  await page.waitForFunction('_tasksLoaded && _clientsLoaded');
}

async function changeStage(page: Page, id: string, stage: string) {
  await cardById(page, id).click();
  await cm(page, 'cm-stage').selectOption(stage);
  await cm(page, 'cm-save').click();
  await waitDeal(id, deal => deal?.data.stage === stage);
}

const clientPrompt = 'Cadastrar esta empresa como cliente no Health Score?';

test('RCI-01 ganhar pelo formulário cria cliente sem contato e mantém vínculo ao reabrir', async ({ page }) => {
  await openIntegratedBoard(page);
  const id = await createDeal(page, 'Órbita');
  const dialogs: string[] = [];
  page.on('dialog', async d => { dialogs.push(d.message()); await d.accept(); });
  await cardById(page, id).click();
  await cm(page, 'cm-contact-name').fill('Contato reservado');
  await cm(page, 'cm-contact-info').fill('privado@example.test');
  await cm(page, 'cm-stage').selectOption('won');
  await cm(page, 'cm-save').click();
  await waitDeal(id, deal => deal?.data.stage === 'won');
  expect(dialogs).toEqual([clientPrompt]);
  const clientId = (await readDeal(id))?.data.clientId;
  expect(Number.isSafeInteger(clientId)).toBe(true);
  const client = await readStoredDoc(`fluxo_clients/${clientId}`);
  expect(JSON.parse(client!.data)).toEqual({
    id: clientId, name: 'Órbita', createdAt: expect.any(String), segment: '', notes: '', dueDay: '',
    contracts: [], payments: [], csContacts: [], meetings: [],
  });
  await page.reload();
  await cm(page, 'nav-comercial').click();
  await page.waitForFunction('_tasksLoaded && _clientsLoaded');
  await changeStage(page, id, 'proposal');
  expect((await readDeal(id))?.data.clientId).toBe(clientId);
  await changeStage(page, id, 'won');
  expect(dialogs).toEqual([clientPrompt]);
  expect((await readDeal(id))?.data.clientId).toBe(clientId);
  expect(await page.evaluate('clients.length')).toBe(1);
});

test('RCI-02 cancelar mantém a venda ganha sem cliente', async ({ page }) => {
  await openIntegratedBoard(page);
  const dialogs: string[] = [];
  page.once('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
  const id = await createDeal(page, 'Cancelada', undefined, 'won');
  await waitDeal(id, deal => deal?.data.stage === 'won');
  expect(dialogs).toEqual([clientPrompt]);
  expect((await readDeal(id))?.data.clientId).toBeNull();
  expect(await page.evaluate('clients.length')).toBe(0);
});

test('RCI-01 mover para Ganho liga por nome normalizado e avisa sem duplicar', async ({ page }) => {
  await seedClient(makeClientWithPlan({ id: 71, name: '  ÓRBITA  ' }));
  await seedStoredDoc('fluxo_deals/antigo', { id: 'antigo', company: 'orbita', stage: 'lead', clientId: 99 });
  await openIntegratedBoard(page);
  await expect(cardById(page, 'antigo')).toBeVisible();
  const dialogs: string[] = [];
  page.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
  await page.evaluate("cmMoveDeal('antigo', 'won')");
  await expect(page.locator('.toast')).toContainText(/cliente/i);
  await waitDeal('antigo', deal => deal?.data.clientId === 71);
  expect(dialogs).toEqual([]);
  expect(await page.evaluate('clients.length')).toBe(1);
});

const nextDate = '2027-02-10';
async function fillStep(page: Page) {
  await cm(page, 'cm-company').fill('Acme');
  await cm(page, 'cm-next-step').fill('Telefonar');
  await cm(page, 'cm-next-date').fill(nextDate);
  await cm(page, 'cm-save').click();
}
async function withStep(page: Page) {
  await openIntegratedBoard(page);
  await cm(page, 'cm-new').click();
  await fillStep(page);
  await expect.poll(readTasks, { timeout }).toHaveLength(2);
  const id = await cm(page, 'cm-card').getAttribute('data-deal-id');
  expect(id).toBeTruthy();
  return id!;
}

test('RCI-10/11 salva e edita a mesma tarefa da Julia, preservando o vínculo no editor', async ({ page }) => {
  const id = await withStep(page);
  const task = (await readTasks())[1]!;
  expect(task).toMatchObject({ dealId: id, title: 'Telefonar — Acme', date: nextDate, done: false,
    owner: 'Julia', category: 'Sucesso do Cliente', priority: 'medium', clientId: null });
  await page.evaluate(`editTask(${task.id})`);
  await page.locator('#taskDescInput').fill('Nota local');
  await page.locator('#saveTaskBtn').click();
  await expect.poll(readTasks).toMatchObject([{}, { dealId: id, desc: 'Nota local' }]);
  await cardById(page, id).click();
  await cm(page, 'cm-company').fill('Acme II');
  await cm(page, 'cm-next-step').fill('Visitar');
  await cm(page, 'cm-next-date').fill('2027-02-11');
  await cm(page, 'cm-save').click();
  await expect.poll(readTasks).toMatchObject([{}, { id: task.id, dealId: id, desc: 'Nota local',
    title: 'Visitar — Acme II', date: '2027-02-11' }]);
});

for (const action of ['won', 'lost', 'cm-next-step', 'cm-next-date', 'delete'] as const) {
  test(`RCI-12 remove a pendente ao mudar o cartão (${action})`, async ({ page }) => {
    const id = await withStep(page);
    if (action === 'won' || action === 'lost') {
      await changeStage(page, id, action);
    } else {
      await cardById(page, id).click();
      if (action === 'delete') {
        page.once('dialog', d => { void d.accept(); });
        await cm(page, 'cm-delete').click();
      } else {
        await cm(page, action).fill('');
        await cm(page, 'cm-save').click();
      }
    }
    if (action === 'won') {
      await expect.poll(readTasks).toMatchObject([{ id: 1 }, { onboardingDealId: id, title: 'Onboarding — Acme' }]);
      expect((await readTasks()).some(t => t.dealId === id)).toBe(false);
    } else await expect.poll(readTasks).toEqual([expect.objectContaining({ id: 1 })]);
  });
}

test('RCI-13 concluída fica e só há nova pendente quando muda o passo ou a data', async ({ page }) => {
  const id = await withStep(page);
  const task = (await readTasks())[1]!;
  await page.evaluate(`toggleDone(${task.id})`);
  const done = { ...task, done: true };
  await expect.poll(readTasks).toMatchObject([{}, done]);
  await changeStage(page, id, 'proposal');
  expect(await page.evaluate('tasks.length')).toBe(2);
  await cardById(page, id).click();
  await cm(page, 'cm-next-date').fill('2027-02-11');
  await cm(page, 'cm-save').click();
  await expect.poll(readTasks).toMatchObject([{}, done, { date: '2027-02-11', done: false, dealId: id }]);
  await changeStage(page, id, 'lost');
  await expect.poll(readTasks).toMatchObject([{}, done]);
});

test('RCI-14 snapshot não cria tarefa, mover cartão antigo cria com o cliente vinculado', async ({ page }) => {
  await seedClient(makeClientWithPlan({ id: 72, name: 'Acme' }));
  await openIntegratedBoard(page);
  await seedStoredDoc('fluxo_deals/externo', { id: 'externo', company: 'Acme', stage: 'lead',
    clientId: 72, nextStep: 'Telefonar', nextStepDate: nextDate }, userByKey('ceo').uid);
  await expect(cardById(page, 'externo')).toBeVisible();
  expect(await page.evaluate('tasks.length')).toBe(1);
  expect(await readTasks()).toHaveLength(1);
  await page.evaluate("cmMoveDeal('externo', 'proposal')");
  await expect.poll(readTasks).toMatchObject([{}, { clientId: 72, dealId: 'externo', owner: 'Julia' }]);
});

test('RCI-10 envio de lead com próximo passo também cria tarefa', async ({ page }) => {
  await seedLead('brf_passo');
  await loginAs(page, userByKey('ceo'));
  await page.waitForFunction('_tasksLoaded && _clientsLoaded');
  await page.getByTestId('nav-leads').click();
  await page.getByTestId('lead-row').click();
  await page.getByTestId('lead-send-detail').click();
  await fillStep(page);
  await expect.poll(readTasks).toMatchObject([{}, { dealId: 'ld_brf_passo', owner: 'Julia' }]);
});

test('RCI dados incompletos avisam e nem a outra sessão gera cliente ou tarefa', async ({ page, browser, baseURL }) => {
  await openIntegratedBoard(page);
  const second = await loginInFreshContext(browser, baseURL, userByKey('ceo'));
  try {
    await cm(second.page, 'nav-comercial').click();
    await second.page.waitForFunction('_tasksLoaded && _clientsLoaded');
    const dialogs: string[] = [];
    for (const tab of [page, second.page]) {
      tab.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
    }
    await page.evaluate('_clientsLoaded = false');
    await cm(page, 'cm-new').click();
    await fillStep(page);
    await expect(page.locator('.toast.warning')).toBeVisible();
    const remoteCard = cm(second.page, 'cm-card').filter({ hasText: 'Acme' });
    await expect(remoteCard).toBeVisible({ timeout });
    const id = await remoteCard.getAttribute('data-deal-id');
    expect(await page.evaluate('tasks.length')).toBe(1);
    expect(await second.page.evaluate('tasks.length')).toBe(1);
    expect(await readTasks()).toHaveLength(1);
    await page.evaluate('_clientsLoaded = true; _tasksLoaded = false');
    await changeStage(page, id!, 'won');
    await expect(page.locator('.toast.warning')).toBeVisible();
    await expect(cm(second.page, 'cm-col-won')).toContainText('Acme', { timeout });
    expect(dialogs).toEqual([]);
    expect(await page.evaluate('clients.length')).toBe(0);
    expect(await second.page.evaluate('clients.length')).toBe(0);
  } finally { await second.close(); }
});


test('RCI-15 cria onboarding na transição, preserva edição e remove ao sair ou excluir', async ({page}) => {
  await seedClient(makeClientWithPlan({id:73, name:'Acme'}));
  await openIntegratedBoard(page);
  const id = await createDeal(page, 'Acme');
  await changeStage(page, id, 'won');
  await expect.poll(readTasks).toMatchObject([{}, {onboardingDealId:id, title:'Onboarding — Acme', owner:'Julia', date:todayLocal(), category:'Sucesso do Cliente', priority:'medium', clientId:73, done:false}]);
  const task = (await readTasks())[1]!;
  expect(task.dealId).toBeUndefined();
  await page.evaluate(`editTask(${task.id})`);
  await page.locator('#taskDescInput').fill('Editada');
  await page.locator('#saveTaskBtn').click();
  await expect.poll(readTasks).toMatchObject([{}, {onboardingDealId:id, desc:'Editada'}]);
  await changeStage(page, id, 'won');
  expect(await readTasks()).toHaveLength(2);
  await changeStage(page, id, 'proposal');
  await expect.poll(readTasks).toHaveLength(1);
  await changeStage(page, id, 'won');
  await expect.poll(readTasks).toHaveLength(2);
  await cardById(page, id).click();
  page.once('dialog', d => void d.accept());
  await cm(page, 'cm-delete').click();
  await expect.poll(readTasks).toHaveLength(1);
});

test('RCI-15 onboarding concluído permanece e não duplica ao ganhar novamente', async ({page}) => {
  await openIntegratedBoard(page);
  page.on('dialog', d => void d.dismiss());
  const id = await createDeal(page, 'Sem cliente', undefined, 'won');
  await expect.poll(readTasks).toMatchObject([{}, {onboardingDealId:id, clientId:null}]);
  const task = (await readTasks())[1]!;
  await page.evaluate(`toggleDone(${task.id})`);
  await expect.poll(readTasks).toMatchObject([{}, {id:task.id, done:true}]);
  await changeStage(page, id, 'proposal');
  await changeStage(page, id, 'won');
  await expect.poll(readTasks).toMatchObject([{}, {id:task.id, done:true, onboardingDealId:id}]);
  expect(await readTasks()).toHaveLength(2);
});

test('RCI-15 lead criado diretamente ganho gera onboarding', async ({page}) => {
  await seedLead('brf_onboarding');
  await loginAs(page, userByKey('ceo'));
  await page.waitForFunction('_tasksLoaded && _clientsLoaded');
  await page.getByTestId('nav-leads').click();
  await page.getByTestId('lead-row').click();
  await page.getByTestId('lead-send-detail').click();
  await cm(page, 'cm-company').fill('Lead convertido');
  await cm(page, 'cm-stage').selectOption('won');
  page.once('dialog', d => void d.dismiss());
  await cm(page, 'cm-save').click();
  await expect.poll(readTasks).toMatchObject([{}, {onboardingDealId:'ld_brf_onboarding', title:'Onboarding — Lead convertido', clientId:null, owner:'Julia'}]);
});
