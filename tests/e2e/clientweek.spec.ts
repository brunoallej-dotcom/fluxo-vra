// CWE01–CWE19: aceitação test-first da Semana do Cliente (CWE17–CWE19: Leva 1.1).
import { expect, test, type Browser, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs } from './support/app.ts';
import { readStoredDoc, resetEmulators, seedAll, seedStoredDoc } from './support/emulator.ts';
import { cw, readCw, listCw, readProfileActive, seedProfileWithActive, type Entry, type Profile, type Week } from './support/clientweek.ts';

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
const fixed = async (page: Page, date = '2026-12-09T12:00:00-03:00') => page.clock.setFixedTime(new Date(date));
async function secondSession(browser: Browser, baseURL: string | undefined) {
  const context = await browser.newContext({ baseURL, timezoneId: 'America/Sao_Paulo' });
  const page = await context.newPage(); await fixed(page); await loginAs(page, userByKey('ceo'));
  return { page, close: () => context.close() };
}
async function confirmCancel(page: Page, button: ReturnType<Page['getByRole']>, expected: string) {
  const message = new Promise<string>(resolve => page.once('dialog', dialog => { resolve(dialog.message()); void dialog.accept(); }));
  await button.click(); expect(await message).toBe(expected);
}
const row = (page: Page) => cw(page, 'cw-row').filter({ hasText: clientName });
const goal = (page: Page, id: string) => page.locator(`[data-testid="cw-numbers-goal"][data-goal-id="${id}"]`);
const check = (page: Page, id: string) => page.locator(`[data-testid="cw-check"][data-item-id="${id}"]`);
async function open(page: Page, role: 'staff' | 'ceo' = 'staff') {
  await fixed(page); await loginAs(page, userByKey(role));
  await expect(cw(page, 'nav-clientweek')).toBeVisible({ timeout: 4_000 });
  await cw(page, 'nav-clientweek').click(); await expect(cw(page, 'cw-board')).toBeVisible({ timeout });
}
async function detail(page: Page) { await row(page).click(); await expect(cw(page, 'cw-detail')).toBeVisible({ timeout }); }
async function numbers(page: Page) { await expect(cw(page, 'cw-edit-numbers')).toBeEnabled({ timeout }); await cw(page, 'cw-edit-numbers').click(); await expect(cw(page, 'cw-numbers-modal')).toBeVisible({ timeout }); }
async function waitWeek(predicate: (value: Week | undefined) => boolean) {
  await expect.poll(async () => predicate((await readCw<Week>('fluxo_cw_weeks', weekId()))?.data), { timeout }).toBe(true);
}
test.use({ actionTimeout: timeout, navigationTimeout: 15_000, timezoneId: 'America/Sao_Paulo' });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); await seedStoredDoc(`fluxo_clients/${clientId}`, { id: Number(clientId), name: clientName }); });

test('CWE01 navegação para equipe e CEO', async ({ page, browser, baseURL }) => {
  await open(page); await expect(page.locator('#page-clientweek')).toBeVisible();
  await expect(page.locator('#pageTitle')).toHaveText('Semana do Cliente');
  expect(await cw(page, 'nav-clientweek').evaluate(el => el.previousElementSibling?.textContent)).toContain('Social Media');
  const ceo = await secondSession(browser, baseURL);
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
  await expect(page.getByText('Ficha salva', { exact: true })).toBeVisible({ timeout });
  await expect(row(page).getByTestId('cw-row-progress')).toContainText('0/12', { timeout });
  await expect.poll(async () => (await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.goals.filter(g => g.enabled).length, { timeout }).toBe(3);
  const saved = await readCw<Profile>('fluxo_cw_profiles', clientId); expect(saved?.data.active).toBe(true); expect(saved?.updatedBy).toBe(userByKey('staff').uid);
});
test('CWE04 ficha exige cliente e objetivo', async ({ page }) => {
  await open(page); await cw(page, 'cw-add-client').click(); await cw(page, 'cw-profile-save').click();
  await expect(cw(page, 'cw-profile-error')).toHaveText('Escolha o cliente.'); await cw(page, 'cw-profile-client').selectOption(clientId);
  for (const id of goals) await page.locator(`[data-testid="cw-goal-enabled"][value="${id}"]`).uncheck();
  await cw(page, 'cw-profile-save').click(); await expect(cw(page, 'cw-profile-error')).toHaveText('Escolha pelo menos um objetivo.');
  await cw(page, 'cw-profile-goal').first().getByTestId('cw-goal-enabled').check();
  await cw(page, 'cw-profile-goal').first().getByTestId('cw-p-challenge').fill('Novo desafio');
  await confirmCancel(page, cw(page, 'cw-profile-modal').getByRole('button', { name: 'Cancelar' }), 'Descartar as alterações da ficha?');
  expect(await listCw('fluxo_cw_profiles')).toEqual([]);
});
test('CWE05 marcar rotina grava semana e atualiza painel', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await expect(check(page, 'mon_report_prepared')).toBeEnabled({ timeout }); await check(page, 'mon_report_prepared').click();
  await waitWeek(w => w?.checklistDone.includes('mon_report_prepared') ?? false); await cw(page, 'cw-back').click(); await expect(row(page).getByTestId('cw-row-progress')).toContainText('1/12', { timeout });
});
test('CWE06 atrasos respeitam início, futuro e domingo', async ({ page }) => {
  await seedStoredDoc(`fluxo_cw_profiles/${clientId}`, { ...profile(), startedAt: '2026-11-30' });
  await open(page); await expect(row(page).getByTestId('cw-row-late')).toContainText('6', { timeout }); await detail(page);
  const late = page.locator('[data-testid="cw-check"][data-late="true"]');
  await expect(late).toHaveCount(6);
  for (const id of ['mon_creative_request', 'mon_group_message', 'mon_cs_message', 'mon_report_prepared', 'tue_report_sent', 'tue_audience_optimized'])
    await expect(check(page, id)).toHaveAttribute('data-late', 'true');
  await expect(page.locator('label', { has: check(page, 'mon_report_prepared') })).toContainText('atrasado');
  await cw(page, 'cw-week-next').click(); await expect(cw(page, 'cw-week-label')).toContainText('14/12'); await expect(late).toHaveCount(0);
  await cw(page, 'cw-week-prev').click(); await cw(page, 'cw-week-prev').click(); await cw(page, 'cw-week-prev').click();
  await expect(cw(page, 'cw-week-label')).toContainText('23/11'); await expect(late).toHaveCount(0);
  await fixed(page, '2026-12-13T12:00:00-03:00'); await cw(page, 'cw-week-today').click();
  await expect(cw(page, 'cw-week-label')).toContainText('07/12'); await expect(late).toHaveCount(12);
});
test('CWE07 preenche mensagens e calcula custo', async ({ page }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page);
  await goal(page, 'messages').getByTestId('cw-f-result').fill('40'); await goal(page, 'messages').getByTestId('cw-f-investment').fill('100'); await cw(page, 'cw-numbers-save').click();
  await expect(page.getByText('Semana salva', { exact: true })).toBeVisible({ timeout });
  await expect(page.locator('[data-testid="cw-goal-card"][data-goal-id="messages"]')).toContainText('Custo por mensagem');
  await expect(page.locator('[data-testid="cw-goal-card"][data-goal-id="messages"]').getByTestId('cw-cost')).toContainText('R$ 2,50');
  await waitWeek(w => w?.entries.some(e => e.goalId === 'messages' && e.result === 40 && e.investment === 100) ?? false);
  await numbers(page); await goal(page, 'messages').getByTestId('cw-f-note').fill('Alteração descartada');
  await confirmCancel(page, cw(page, 'cw-numbers-modal').getByRole('button', { name: 'Cancelar' }), 'Descartar as alterações desta semana?');
});
test('CWE08 preserva marcação concorrente ao salvar números', async ({ page, browser, baseURL }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page);
  const ceo = await secondSession(browser, baseURL);
  try {
    await cw(ceo.page, 'nav-clientweek').click(); await detail(ceo.page); await expect(check(ceo.page, 'mon_report_prepared')).toBeEnabled({ timeout }); await check(ceo.page, 'mon_report_prepared').click();
    await waitWeek(w => w?.checklistDone.includes('mon_report_prepared') ?? false);
    await goal(page, 'followers').getByTestId('cw-f-result').fill('50'); await goal(page, 'followers').getByTestId('cw-f-investment').fill('100'); await cw(page, 'cw-numbers-save').click();
    await waitWeek(w => !!w?.checklistDone.includes('mon_report_prepared') && w.entries.some(e => e.goalId === 'followers' && e.result === 50 && e.investment === 100));
    await expect(cw(page, 'cw-numbers-modal')).toBeHidden({ timeout }); await expect(check(page, 'mon_report_prepared')).toBeChecked({ timeout });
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
  const total = table.getByTestId('cw-month-total'); await expect(total).toContainText('100'); await expect(total).toContainText('R$ 300,00'); await expect(total).toContainText('R$ 3,00');
  await table.locator('[data-testid="cw-month-row"][data-week-start="2026-11-30"]').click(); await expect(cw(page, 'cw-week-label')).toContainText('Semana 1'); await expect(cw(page, 'cw-month')).toBeHidden(); await expect(check(page, 'mon_report_prepared')).toBeVisible();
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
  const unsafeProfile = { ...profile(), goals: profile().goals.map(g => g.goalId === 'messages' ? { ...g, challenge: payload, tracking: 'javascript:alert(1)' } : g) };
  await seedStoredDoc(`fluxo_cw_profiles/${clientId}`, unsafeProfile); await seedWeek(today, [e]); await open(page); await detail(page); await expect(cw(page, 'cw-detail')).toContainText(payload); await expect(cw(page, 'cw-detail')).toContainText('javascript:alert(1)');
  await expect(cw(page, 'cw-detail').locator('a[href^="javascript:"]')).toHaveCount(0); expect(await page.evaluate(() => (window as Window & { __xss?: number }).__xss)).toBeUndefined();
  await numbers(page); await goal(page, 'messages').getByTestId('cw-f-bestCreative').fill('https://exemplo.com/criativo'); await cw(page, 'cw-numbers-save').click();
  const link = cw(page, 'cw-detail').getByRole('link', { name: 'https://exemplo.com/criativo' });
  await expect(link).toHaveAttribute('href', 'https://exemplo.com/criativo'); await expect(link).toHaveAttribute('target', '_blank'); await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  await cw(page, 'cw-tab-profile').click(); const view = cw(page, 'cw-profile-view');
  await expect(view).toContainText(payload); await expect(view).toContainText('javascript:alert(1)');
  await expect(view.locator('a[href^="javascript:"]')).toHaveCount(0); expect(await page.evaluate(() => (window as Window & { __xss?: number }).__xss)).toBeUndefined();
});
test('CWE14 CEO exclui e equipe retoma acompanhamento com ficha e semanas preservadas', async ({ page, browser, baseURL }) => {
  const oldProfile = { ...profile(), goals: profile().goals.map(g => g.goalId === 'messages' ? { ...g, challenge: 'Desafio antigo' } : g.goalId === 'awareness' ? { ...g, enabled: false } : g) };
  await seedProfileWithActive(clientId, oldProfile, true);
  await seedWeek(today, [entry('messages', 40, 100)], ['mon_report_prepared']);
  await seedWeek('2026-11-30', [entry('followers', 10, 50)]);
  const weeksBefore = await listCw<Week>('fluxo_cw_weeks');
  const weekDocsBefore = await Promise.all([today, '2026-11-30'].map(date => readStoredDoc(`fluxo_cw_weeks/${weekId(date)}`)));
  await open(page, 'ceo'); await detail(page);
  await confirmCancel(page, cw(page, 'cw-exclude'), `Excluir ${clientName} da Semana do Cliente? O histórico continua guardado e dá para acompanhar de novo depois.`);
  await expect(page.getByText('Cliente excluído da lista', { exact: true })).toBeVisible({ timeout });
  await expect(cw(page, 'cw-board')).toBeVisible({ timeout }); await expect(row(page)).toHaveCount(0, { timeout });
  await expect.poll(() => readProfileActive(clientId), { timeout }).toBe(false);
  expect(await listCw<Week>('fluxo_cw_weeks')).toEqual(weeksBefore);
  expect(await Promise.all([today, '2026-11-30'].map(date => readStoredDoc(`fluxo_cw_weeks/${weekId(date)}`)))).toEqual(weekDocsBefore);
  const context = await browser.newContext({ baseURL, timezoneId: 'America/Sao_Paulo' });
  try {
    const staff = await context.newPage(); await open(staff);
    await cw(staff, 'cw-add-client').click();
    await expect(cw(staff, 'cw-profile-client').locator(`option[value="${clientId}"]`)).toHaveText(`${clientName} (excluído)`);
    await cw(staff, 'cw-profile-client').selectOption(clientId);
    const messages = staff.locator('[data-testid="cw-profile-goal"][data-goal-id="messages"]');
    await expect(messages.getByTestId('cw-p-challenge')).toHaveValue('Desafio antigo'); await cw(staff, 'cw-profile-save').click();
    await expect(row(staff)).toBeVisible({ timeout }); await expect.poll(() => readProfileActive(clientId), { timeout }).toBe(true);
    expect((await readCw<Profile>('fluxo_cw_profiles', clientId))?.data.goals).toEqual(oldProfile.goals);
    expect(await listCw<Week>('fluxo_cw_weeks')).toEqual(weeksBefore);
    expect(await Promise.all([today, '2026-11-30'].map(date => readStoredDoc(`fluxo_cw_weeks/${weekId(date)}`)))).toEqual(weekDocsBefore);
  } finally { await context.close(); }
});

test('CWE17 equipe não vê excluir nem parar de acompanhar', async ({ page }) => {
  await seedProfileWithActive(clientId, profile(), true); await open(page); await detail(page);
  await expect(cw(page, 'cw-exclude')).toHaveCount(0);
  await cw(page, 'cw-tab-profile').click(); await cw(page, 'cw-edit-profile').click();
  await expect(cw(page, 'cw-profile-modal')).toBeVisible();
  await expect(cw(page, 'cw-profile-modal').getByTestId('cw-profile-stop')).toHaveCount(0);
});

test('CWE18 CEO cancela exclusão sem alterar a ficha', async ({ page }) => {
  await seedProfileWithActive(clientId, profile(), true);
  const before = await readStoredDoc(`fluxo_cw_profiles/${clientId}`);
  await open(page, 'ceo'); await detail(page);
  const message = new Promise<string>(resolve => page.once('dialog', dialog => { resolve(dialog.message()); void dialog.dismiss(); }));
  await cw(page, 'cw-exclude').click();
  expect(await message).toBe(`Excluir ${clientName} da Semana do Cliente? O histórico continua guardado e dá para acompanhar de novo depois.`);
  await expect(cw(page, 'cw-detail')).toBeVisible();
  await cw(page, 'cw-back').click(); await expect(row(page)).toBeVisible({ timeout });
  expect(await readProfileActive(clientId)).toBe(true);
  expect(await readStoredDoc(`fluxo_cw_profiles/${clientId}`)).toEqual(before);
});

test('CWE19 ficha legada com active false só no JSON aparece no painel', async ({ page }) => {
  await seedStoredDoc(`fluxo_cw_profiles/${clientId}`, profile(false));
  expect(await readProfileActive(clientId)).toBeUndefined();
  await open(page); await expect(row(page)).toBeVisible({ timeout });
});

test('CWE15 ordena atrasos e mostra somente objetivos ativos na ficha', async ({ page }) => {
  const secondId = '1733500000124';
  await seedStoredDoc(`fluxo_clients/${secondId}`, { id: Number(secondId), name: 'Cliente Z Semana' });
  const onlyMessages = { ...profile(), startedAt: '2026-11-30', goals: profile().goals.map(g => ({ ...g, enabled: g.goalId === 'messages' })) };
  await seedStoredDoc(`fluxo_cw_profiles/${clientId}`, onlyMessages);
  await seedStoredDoc(`fluxo_cw_profiles/${secondId}`, { ...profile(), clientId: secondId, startedAt: '2026-11-30' });
  await seedWeek(today, [], ['mon_creative_request', 'mon_group_message', 'mon_cs_message', 'mon_report_prepared', 'tue_report_sent', 'tue_audience_optimized']);
  await open(page);
  await expect(cw(page, 'cw-row')).toHaveCount(2, { timeout });
  await expect(cw(page, 'cw-row').nth(0)).toContainText('Cliente Z Semana');
  await expect(cw(page, 'cw-row').nth(1)).toContainText(clientName);
  await detail(page); await cw(page, 'cw-tab-profile').click();
  const view = cw(page, 'cw-profile-view'); await expect(view).toContainText('Mensagens');
  await expect(view).not.toContainText('Seguidores'); await expect(view).not.toContainText('Ser mais conhecido');
  await expect(cw(page, 'cw-edit-profile')).toBeVisible();
});

test('CWE16 falha offline preserva modal e não grava ao reconectar', async ({ page, context }) => {
  await seedProfile(); await open(page); await detail(page); await numbers(page);
  const result = goal(page, 'messages').getByTestId('cw-f-result'); await result.fill('10');
  try {
    await context.setOffline(true); await cw(page, 'cw-numbers-save').click();
    await expect(page.getByText('Sem conexão: não foi possível salvar. Tente de novo quando a internet voltar.', { exact: true })).toBeVisible({ timeout });
    await expect(cw(page, 'cw-numbers-modal')).toBeVisible(); await expect(result).toHaveValue('10');
    await expect(cw(page, 'cw-week-loading')).toHaveText('Sem conexão: a semana fica só para leitura.', { timeout });
    const checks = cw(page, 'cw-check'); await expect(checks).toHaveCount(12);
    for (let i = 0; i < 12; i++) await expect(checks.nth(i)).toBeDisabled({ timeout });
  } finally { await context.setOffline(false); }
  await expect(check(page, 'mon_report_prepared')).toBeEnabled({ timeout });
  await expect(page.locator('#syncText')).toHaveText('Sincronizado', { timeout });
  expect(await readCw<Week>('fluxo_cw_weeks', weekId())).toBeNull();
});
