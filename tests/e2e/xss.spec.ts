// LD3 — endurecimento contra XSS antes de o Fluxo receber dados de fora do time
// (spec docs/specs/leads-meta.md, RLD-80–82, casos XE01–XE04).
import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs } from './support/app.ts';
import { resetEmulators, seedAll, seedStoredDoc } from './support/emulator.ts';
import { makeClientWithPlan, makeTask, seedTasks, type Task } from './support/tasks.ts';

const PAYLOAD = '<img src=x onerror="window.__xss=1">';
const BREAK = "'-alert(1)-'";
const BAD_ID = '1);window.__xss=1;(';

interface Watch { dialogs: number; unsafe: string[] }
function watch(page: Page): Watch {
  const w: Watch = { dialogs: 0, unsafe: [] };
  page.on('dialog', d => { w.dialogs++; void d.dismiss(); });
  page.on('console', m => { if (m.type() === 'error' && m.text().startsWith('unsafe-id')) w.unsafe.push(m.text()); });
  return w;
}
async function expectNoXss(page: Page, w: Watch) {
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  expect(w.dialogs).toBe(0);
}
async function login(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00-03:00'));
  await loginAs(page, userByKey('ceo'));
}
const nav = (page: Page, id: string) => page.locator(`.sidebar .nav-item[data-page="${id}"]`).click();

test.use({ timezoneId: 'America/Sao_Paulo', actionTimeout: AUTH_TIMEOUT });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); await seedTasks([]); });

test('XE01 horário malicioso da tarefa na linha do tempo da CEO View vira texto', async ({ page }) => {
  const w = watch(page);
  await seedTasks([makeTask({ id: 1, title: 'Com horário', time: '09:00' + PAYLOAD, owner: 'Bruno' })]);
  await login(page);
  await nav(page, 'ceo');
  const sub = page.locator('.tl-task .tl-sub').first();
  await expect(sub).toContainText('<img', { timeout: AUTH_TIMEOUT });
  await expectNoXss(page, w);
});

test('XE02 horário e data maliciosos da reunião do cliente viram texto', async ({ page }) => {
  const w = watch(page);
  const base = makeClientWithPlan({ id: 1001, name: 'Alfa' });
  const meeting = { title: 'Reunião', tldvUrl: '', transcript: '', actionPlan: [] };
  await seedStoredDoc('fluxo_clients/1001', {
    ...base,
    meetings: [
      { ...meeting, id: 2001, date: '2026-12-02', start: PAYLOAD, end: BREAK },
      { ...meeting, id: 2002, date: '2026-12-01"><img src=x onerror="window.__xss=1">', start: '', end: '' },
    ],
  });
  await login(page);
  await nav(page, 'health');
  await page.locator('.hs-card').filter({ hasText: 'Alfa' }).click();
  await page.locator('.ul-tabs button').getByText('Reuniões', { exact: true }).click();
  await expect(page.locator('.hsm-when')).toContainText('<img', { timeout: AUTH_TIMEOUT });
  await expect(page.locator('.hsm-when')).toContainText(BREAK);
  await expect(page.locator('.hs-mchips')).toBeVisible();
  await expect(page.locator('.hs-mchips')).not.toContainText('<img');
  await expectNoXss(page, w);
});

test('XE02b datas maliciosas de contrato, pagamento e contato de CS não viram HTML', async ({ page }) => {
  const w = watch(page);
  const bad = '2026-01-01' + PAYLOAD;
  await seedStoredDoc('fluxo_clients/1001', {
    ...makeClientWithPlan({ id: 1001, name: 'Alfa' }),
    contracts: [{ id: 1, title: 'Contrato', startDate: bad, endDate: 'x' + PAYLOAD }],
    payments: [{ id: 1, dueDate: bad, amount: 100, status: 'em_dia' }],
    csContacts: [{ id: 1, date: bad, channel: 'WhatsApp', note: '' }],
  });
  await login(page);
  await nav(page, 'health');
  await page.locator('.hs-card').filter({ hasText: 'Alfa' }).click();
  for (const tab of ['Contratos', 'Financeiro', 'CS']) {
    await page.locator('.ul-tabs button').getByText(tab, { exact: true }).click();
    await expect(page.locator('.ul-tabs button.active')).toHaveText(tab);
    await expect(page.locator('#page-health')).toContainText('01/01/2026');
    await expectNoXss(page, w);
  }
});

test('XE03 rotina e prioridade maliciosas não injetam HTML; bloco com id inválido some', async ({ page }) => {
  const w = watch(page);
  const block = (o: Record<string, string>) => ({ type: 'free', icon: '', end: '', subs: [], ...o });
  await seedStoredDoc('fluxo/routine', [
    [block({ id: 'r1', title: 'Bloco bom', start: '08:00' + PAYLOAD, end: BREAK }), block({ id: "x');window.__xss=1;('", title: 'Bloco ruim', start: '09:00' })],
    [], [], [], [], [], [],
  ]);
  await seedTasks([{ ...makeTask({ id: 1, title: 'Prioridade estranha' }), priority: 'x" onmouseover="window.__xss=1' } as unknown as Task]);
  await login(page);
  await nav(page, 'rotina');
  await expect(page.locator('.rblk-time').first()).toContainText('<img', { timeout: AUTH_TIMEOUT });
  await expect(page.getByText('Bloco ruim')).toHaveCount(0);
  await nav(page, 'tarefas');
  await expect(page.locator('#task-row-1')).toBeVisible({ timeout: AUTH_TIMEOUT });
  await expect(page.locator('[onmouseover*="__xss"]')).toHaveCount(0);
  await expect.poll(() => w.unsafe.some(t => t.includes('rotina'))).toBe(true);
  await expectNoXss(page, w);
});

test('XE04 tarefa e item de cliente com id inválido são descartados; o resto aparece', async ({ page }) => {
  const w = watch(page);
  await seedTasks([
    makeTask({ id: 1, title: 'Boa 1' }),
    makeTask({ id: 2, title: 'Boa 2' }),
    { ...makeTask({ id: 3, title: 'Ruim' }), id: BAD_ID } as unknown as Task,
  ]);
  await seedStoredDoc('fluxo_clients/1001', { ...makeClientWithPlan({ id: 1001, name: 'Alfa' }), csContacts: [{ id: BAD_ID, date: '2026-12-01', note: 'Contato ruim' }] });
  await seedStoredDoc('fluxo/meetings', [{ id: 'abc', title: 'Reunião ruim', date: '2026-12-10', time: '', participants: [] }]);
  await login(page);
  await nav(page, 'tarefas');
  await expect(page.locator('[id^="task-row-"]')).toHaveCount(2, { timeout: AUTH_TIMEOUT });
  await expect(page.getByText('Ruim', { exact: true })).toHaveCount(0);
  await expect.poll(() => w.unsafe.some(t => t.includes('tarefas'))).toBe(true);
  await expect.poll(() => w.unsafe.some(t => t.includes('clientes'))).toBe(true);
  await expect.poll(() => w.unsafe.some(t => t.includes('reuniões'))).toBe(true);
  await page.locator('#task-row-1 .tk-main').click();
  await expect(page.locator('#taskModal')).toBeVisible();
  await expectNoXss(page, w);
});
