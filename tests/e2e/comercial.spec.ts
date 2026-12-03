// KE01–KE10: testes escritos antes da tela, contra os emuladores demo-fluxo.
import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, loginInFreshContext } from './support/app.ts';
import { resetEmulators, seedAll } from './support/emulator.ts';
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
