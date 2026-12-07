// CWE01–CWE14: aceitação test-first da Semana do Cliente.
import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, loginInFreshContext } from './support/app.ts';
import { resetEmulators, seedAll, seedStoredDoc } from './support/emulator.ts';
import { cw, readCw, listCw, type Entry, type Profile, type Week } from './support/clientweek.ts';

const timeout = AUTH_TIMEOUT;
const clientId = '1733500000123';
const clientName = 'Cliente Teste Semana';
const today = '2026-12-07';
const weekId = (date = today) => `${date}_${clientId}`;
const goals = ['followers', 'messages', 'awareness'];
const profile = (active = true): Profile => ({ clientId, active, goals: goals.map(goalId => ({ goalId, enabled: true, challenge: '', campaigns: '', tracking: '', strategies: '' })), startedAt: '2026-12-01', createdBy: 'Vinicius' });
const entry = (goalId: string, result: number | null = null, investment: number | null = null): Entry => ({ goalId, testDone: '', testResult: '', newCreatives: null, bestCreative: '', clientRequest: '', clientAction: '', result, investment, note: '' });
const week = (date = today, entries: Entry[] = [], checklistDone: string[] = []): Week => ({ id: weekId(date), clientId, weekStart: date, entries, checklistDone });
const seedProfile = async (active = true) => seedStoredDoc(`fluxo_cw_profiles/${clientId}`, profile(active));
const seedWeek = async (date = today, entries: Entry[] = [], checks: string[] = []) => seedStoredDoc(`fluxo_cw_weeks/${weekId(date)}`, week(date, entries, checks));
const fixed = async (page: Page) => page.clock.setFixedTime(new Date('2026-12-09T12:00:00'));
const row = (page: Page) => cw(page, 'cw-row').filter({ hasText: clientName });
const goal = (page: Page, id: string) => cw(page, 'cw-numbers-goal').filter({ has: page.locator(`[data-goal-id="${id}"]`) }).or(page.locator(`[data-testid="cw-numbers-goal"][data-goal-id="${id}"]`));
const check = (page: Page, id: string) => page.locator(`[data-testid="cw-check"][data-item-id="${id}"]`);
async function open(page: Page, role: 'staff' | 'ceo' = 'staff') {
  await fixed(page); await loginAs(page, userByKey(role));
  await expect(cw(page, 'nav-clientweek')).toBeVisible({ timeout: 4_000 });
  await cw(page, 'nav-clientweek').click(); await expect(cw(page, 'cw-board')).toBeVisible({ timeout });
}
async function detail(page: Page) { await row(page).click(); await expect(cw(page, 'cw-detail')).toBeVisible({ timeout }); }
async function numbers(page: Page) { await cw(page, 'cw-edit-numbers').click(); await expect(cw(page, 'cw-numbers-modal')).toBeVisible({ timeout }); }
async function waitWeek(predicate: (value: Week | undefined) => boolean) {
  await expect.poll(async () => predicate((await readCw<Week>('fluxo_cw_weeks', weekId()))?.data), { timeout }).toBe(true);
}
test.use({ actionTimeout: timeout, navigationTimeout: 15_000 });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); await seedStoredDoc(`fluxo_clients/${clientId}`, { id: Number(clientId), name: clientName }); });

test('CWE01 navegação para equipe e CEO', async ({ page, browser, baseURL }) => {
  await open(page); await expect(page.locator('#page-clientweek')).toBeVisible();
  await expect(page.locator('#pageTitle')).toHaveText('Semana do Cliente');
  expect(await cw(page, 'nav-clientweek').evaluate(el => el.previousElementSibling?.textContent)).toContain('Social Media');
  const ceo = await loginInFreshContext(browser, baseURL, userByKey('ceo'));
  try { await expect(cw(ceo.page, 'nav-clientweek')).toBeVisible({ timeout }); await cw(ceo.page, 'nav-clientweek').click(); await expect(cw(ceo.page, 'cw-board')).toBeVisible({ timeout }); await expect(ceo.page.locator('#pageTitle')).toHaveText('Semana do Cliente'); } finally { await ceo.close(); }
});
test('CWE02 navega semanas e volta para hoje', async ({ page }) => {
  await open(page); await expect(cw(page, 'cw-week-label')).toHaveText('Dezembro · Semana 2 · 07/12 a 11/12');
  await cw(page, 'cw-week-prev').click(); await expect(cw(page, 'cw-week-label')).toHaveText('Dezembro · Semana 1 · 30/11 a 04/12');
  await cw(page, 'cw-week-today').click(); await expect(cw(page, 'cw-week-label')).toHaveText('Dezembro · Semana 2 · 07/12 a 11/12');
});
test('CWE03 acompanha cliente com três objetivos', async ({ page }) => {
  await open(page); await expect(cw(page, 'cw-empty')).toHaveText('Nenhum cliente acompanhado ainda. Clique em "＋ Acompanhar cliente" para começar.');
  await cw(page, 'cw-add-client').click(); await cw(page, 'cw-profile-client').selectOption(clientId); await cw(page, 'cw-profile-save').click();
  await expect(row(page).getByTestId('cw-row-progress')).toContainText('0/12', { timeout });
  await expect.poll(async () => (await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.goals.filter(g => g.enabled).length, { timeout }).toBe(3);
  const saved = await readCw<Profile>('fluxo_cw_profiles', clientId); expect(saved?.data.active).toBe(true); expect(saved?.updatedBy).toBe(userByKey('staff').uid);
});
test('CWE04 ficha exige cliente e objetivo', async ({ page }) => {
  await open(page); await cw(page, 'cw-add-client').click(); await cw(page, 'cw-profile-save').click();
  await expect(cw(page, 'cw-profile-error')).toHaveText('Escolha o cliente.'); await cw(page, 'cw-profile-client').selectOption(clientId);
  for (const id of goals) await cw(page, 'cw-goal-enabled').filter({ has: page.locator(`[value="${id}"]`) }).or(page.locator(`[data-testid="cw-goal-enabled"][value="${id}"]`)).uncheck();
  await cw(page, 'cw-profile-save').click(); await expect(cw(page, 'cw-profile-error')).toHaveText('Escolha pelo menos um objetivo.'); expect(await listCw('fluxo_cw_profiles')).toEqual([]);
});
test('CWE05 marcar rotina grava semana e atualiza painel', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await check(page, 'mon_report_prepared').click();
  await waitWeek(w => w?.checklistDone.includes('mon_report_prepared') ?? false); await cw(page, 'cw-back').click(); await expect(row(page).getByTestId('cw-row-progress')).toContainText('1/12', { timeout });
});
test('CWE06 itens atrasados e semana futura', async ({ page }) => {
  await seedProfile(); await open(page); await expect(row(page).getByTestId('cw-row-late')).toContainText('6', { timeout }); await detail(page);
  await expect(cw(page, 'cw-check').filter({ has: page.locator('[data-late="true"]') }).or(page.locator('[data-testid="cw-check"][data-late="true"]'))).toHaveCount(6);
  await cw(page, 'cw-week-next').click(); await expect(page.locator('[data-testid="cw-check"][data-late="true"]')).toHaveCount(0);
});
test('CWE07 preenche mensagens e calcula custo', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page);
  await goal(page, 'messages').getByTestId('cw-f-result').fill('40'); await goal(page, 'messages').getByTestId('cw-f-investment').fill('100'); await cw(page, 'cw-numbers-save').click();
  await expect(page.getByText('Semana salva', { exact: true })).toBeVisible({ timeout });
  await expect(page.locator('[data-testid="cw-goal-card"][data-goal-id="messages"]')).toContainText('Custo por mensagem');
  await expect(page.locator('[data-testid="cw-goal-card"][data-goal-id="messages"]').getByTestId('cw-cost')).toContainText('2,50');
  await waitWeek(w => w?.entries.some(e => e.goalId === 'messages' && e.result === 40 && e.investment === 100) ?? false);
});
test('CWE08 preserva marcação concorrente ao salvar números', async ({ page, browser, baseURL }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page);
  const ceo = await loginInFreshContext(browser, baseURL, userByKey('ceo'));
  try {
    await fixed(ceo.page); await cw(ceo.page, 'nav-clientweek').click(); await detail(ceo.page); await check(ceo.page, 'mon_report_prepared').click();
    await waitWeek(w => w?.checklistDone.includes('mon_report_prepared') ?? false);
    await goal(page, 'followers').getByTestId('cw-f-result').fill('50'); await goal(page, 'followers').getByTestId('cw-f-investment').fill('100'); await cw(page, 'cw-numbers-save').click();
    await waitWeek(w => !!w?.checklistDone.includes('mon_report_prepared') && w.entries.some(e => e.goalId === 'followers' && e.result === 50 && e.investment === 100));
  } finally { await ceo.close(); }
});
test('CWE09 rejeita investimento negativo e resultado fracionário', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page); const section = goal(page, 'messages');
  await section.getByTestId('cw-f-investment').fill('-5'); await cw(page, 'cw-numbers-save').click(); await expect(cw(page, 'cw-numbers-error')).toHaveText('Mensagens: o investimento precisa ser um número igual ou maior que zero.');
  await section.getByTestId('cw-f-investment').fill(''); await section.getByTestId('cw-f-result').fill('2.5'); await cw(page, 'cw-numbers-save').click(); await expect(cw(page, 'cw-numbers-error')).toHaveText('Mensagens: o resultado precisa ser um número inteiro igual ou maior que zero.'); expect(await listCw('fluxo_cw_weeks')).toEqual([]);
});
test('CWE10 mês soma resultados e abre semana', async ({ page }) => {
  await seedProfile(); await seedWeek('2026-11-30', [entry('messages', 40, 100)]); await seedWeek(today, [entry('messages', 60, 200)]); await open(page); await detail(page); await cw(page, 'cw-tab-month').click();
  const table = page.locator('[data-testid="cw-month-table"][data-goal-id="messages"]'); await expect(table.locator('[data-testid="cw-month-row"][data-week-start="2026-11-30"]')).toContainText('40'); await expect(table.locator(`[data-testid="cw-month-row"][data-week-start="${today}"]`)).toContainText('60');
  const total = table.getByTestId('cw-month-total'); await expect(total).toContainText('100'); await expect(total).toContainText('300,00'); await expect(total).toContainText('3,00');
  await table.locator('[data-testid="cw-month-row"][data-week-start="2026-11-30"]').click(); await expect(cw(page, 'cw-week-label')).toContainText('Semana 1'); await expect(cw(page, 'cw-tab-week')).toBeVisible();
});
test('CWE11 copia texto para IA com comparação e ações', async ({ page, context, baseURL }) => {
  await seedProfile(); await seedWeek('2026-11-30', [entry('messages', 40, 100)]); await seedWeek(today, [entry('messages', 60, 200)], ['mon_report_prepared']);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL! }); await open(page); await detail(page); await cw(page, 'cw-copy-ai').click();
  const text = await page.evaluate(() => navigator.clipboard.readText()); expect(text).toContain('Aja como um especialista em sucesso do cliente.'); expect(text).toContain(clientName); expect(text).toContain('Mensagens recebidas: 60 (semana anterior: 40)'); expect(text).toContain('Relatório elaborado');
  await expect(page.getByText('Texto copiado. Cole na IA que preferir.', { exact: true })).toBeVisible({ timeout });
});
test('CWE12 semana vazia não copia', async ({ page, context, baseURL }) => {
  await seedProfile(); await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL! }); await open(page); await detail(page);
  await page.evaluate(() => navigator.clipboard.writeText('anterior')); await cw(page, 'cw-copy-ai').click(); await expect(page.getByText('Preencha a semana antes de copiar.', { exact: true })).toBeVisible({ timeout }); expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('anterior');
});
test('CWE13 texto inseguro aparece literal e não vira link', async ({ page }) => {
  const payload = '<img src=x onerror="window.__xss=1">'; const e = { ...entry('messages', 1, 1), note: payload, bestCreative: 'javascript:alert(1)' };
  await seedProfile(); await seedWeek(today, [e]); await open(page); await detail(page); await expect(cw(page, 'cw-detail')).toContainText(payload); await expect(cw(page, 'cw-detail')).toContainText('javascript:alert(1)');
  await expect(cw(page, 'cw-detail').locator('a[href^="javascript:"]')).toHaveCount(0); expect(await page.evaluate(() => (window as Window & { __xss?: number }).__xss)).toBeUndefined();
});
test('CWE14 para e retoma acompanhamento com ficha preservada', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await cw(page, 'cw-tab-profile').click(); await cw(page, 'cw-edit-profile').click();
  page.once('dialog', dialog => { expect(dialog.message()).toBe(`Parar de acompanhar ${clientName}? O histórico continua guardado e dá para voltar depois.`); void dialog.accept(); });
  await cw(page, 'cw-profile-stop').click(); await expect(row(page)).toHaveCount(0, { timeout }); await expect.poll(async () => (await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.active, { timeout }).toBe(false);
  await cw(page, 'cw-add-client').click(); await expect(cw(page, 'cw-profile-client').locator(`option[value="${clientId}"]`)).toContainText('(parado)'); await cw(page, 'cw-profile-client').selectOption(clientId); await cw(page, 'cw-profile-save').click();
  await expect(row(page)).toBeVisible({ timeout }); await expect.poll(async () => (await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.active, { timeout }).toBe(true); expect((await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.goals).toEqual(profile().goals);
});
