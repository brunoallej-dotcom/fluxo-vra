import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs } from './support/app.ts';
import { resetEmulators, seedAll } from './support/emulator.ts';
import { tk, plan, makeTask, seedTasks, readTasks, makeClientWithPlan, seedClient } from './support/tasks.ts';

const clientId = 1001;
const meetingId = 2001;
const actions = [
  'Enviar relatório — Responsável: Júlia — Prazo sugerido: 04/12/2026.',
  'Revisar campanha — Responsável: Bruno — Prazo sugerido: 18/12/2026.',
  'Acompanhar resultados — Responsável: Júlia — Prazo sugerido: Semanalmente.',
  'Ligar para o cliente — Responsável: Xavier — Prazo combinado: 15/12/2026, até às 18h.',
];
const group = (page: Page, id: string) => page.locator(`[data-testid="tk-group"][data-client-id="${id}"]`);
const meetingTasks = async () => (await readTasks()).filter(t => t.fromMeetingId === meetingId);
const waitCount = async (count: number) => expect.poll(async () => (await meetingTasks()).length, { timeout: AUTH_TIMEOUT }).toBe(count);
async function login(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00-03:00'));
  await loginAs(page, userByKey('ceo'));
}
async function tasksPage(page: Page) { await page.locator('.sidebar .nav-item[data-page="tarefas"]').click(); }
async function meetingPage(page: Page) {
  await page.locator('.sidebar .nav-item[data-page="health"]').click();
  const card = page.locator('.hs-card').filter({ hasText: 'Alfa' });
  await expect.poll(async () => (await card.isVisible()) || (await page.locator('.ul-tabs button').getByText('Reuniões', { exact: true }).isVisible()), { timeout: AUTH_TIMEOUT }).toBe(true);
  if (await card.isVisible()) await card.click();
  await page.locator('.ul-tabs button').getByText('Reuniões', { exact: true }).click();
  await expect(page.locator('.hsm-item').first()).toBeVisible({ timeout: AUTH_TIMEOUT });
}
async function seedGroups() {
  await seedClient(makeClientWithPlan({ id: 1001, name: 'Alfa' }));
  await seedClient(makeClientWithPlan({ id: 1002, name: 'Beta' }));
  await seedTasks([
    makeTask({ id: 1, title: 'Alfa Bruno', clientId: 1001, owner: 'Bruno' }),
    makeTask({ id: 2, title: 'Alfa Julia', clientId: 1001, owner: 'Julia' }),
    makeTask({ id: 3, title: 'Beta Bruno', clientId: 1002 }),
    makeTask({ id: 4, title: 'Sem vínculo' }),
    makeTask({ id: 5, title: 'Cliente removido', clientId: 9999 }),
  ]);
}
async function seedPlan() {
  await seedClient(makeClientWithPlan({ id: clientId, name: 'Alfa', meetingId, meetingDate: '2026-12-02', actions }));
}
async function addAll(page: Page) {
  await page.getByRole('button', { name: 'Adicionar às tarefas', exact: true }).click();
  await expect(plan(page, 'review-row')).toHaveCount(4);
  const date = plan(page, 'review-date').nth(2), owner = plan(page, 'review-owner').nth(3);
  await expect(date).toHaveValue('');
  await expect(owner).toHaveValue('');
  await date.fill('2026-12-10');
  await owner.selectOption('Bruno');
  await plan(page, 'review-confirm').click();
  await waitCount(4);
}

test.use({ timezoneId: 'America/Sao_Paulo', actionTimeout: AUTH_TIMEOUT });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); await seedTasks([]); });

test('TKE01 agrupa e ordena clientes, inclusive vínculo inexistente', async ({ page }) => {
  await seedGroups(); await login(page); await tasksPage(page);
  await expect(tk(page, 'tk-group')).toHaveCount(3);
  await expect(tk(page, 'tk-group').locator('.tk-group-name')).toHaveText(['Alfa', 'Beta', 'Sem cliente']);
  await expect(tk(page, 'tk-group-count')).toHaveText(['2', '1', '2']);
  await expect(group(page, 'none').locator('.tk-row')).toHaveCount(2);
  await expect(group(page, 'none').locator('#task-row-5')).toBeVisible();
});
test('TKE02 filtra cliente, sem cliente e todos', async ({ page }) => {
  await seedGroups(); await login(page); await tasksPage(page);
  const filter = tk(page, 'tk-client-filter');
  await expect(filter.locator('option')).toHaveText(['Cliente', 'Sem cliente', 'Alfa', 'Beta']);
  await filter.selectOption('1001'); await expect(tk(page, 'tk-group')).toHaveCount(1); await expect(group(page, '1001')).toBeVisible();
  await filter.selectOption('none'); await expect(tk(page, 'tk-group')).toHaveCount(1); await expect(group(page, 'none')).toBeVisible();
  await filter.selectOption('all'); await expect(tk(page, 'tk-group')).toHaveCount(3);
});
test('TKE03 combina cliente, responsável e busca', async ({ page }) => {
  await seedGroups(); await login(page); await tasksPage(page);
  await tk(page, 'tk-client-filter').selectOption('1001');
  await page.locator('#tkOwnerSeg').getByRole('button', { name: 'Bruno', exact: true }).click();
  await page.locator('#searchInput').fill('Alfa');
  await expect(tk(page, 'tk-group')).toHaveCount(1); await expect(group(page, '1001').locator('.tk-row')).toHaveCount(1);
  await expect(page.locator('#task-row-1')).toBeVisible();
  await page.locator('#searchInput').fill('inexistente');
  await expect(tk(page, 'tk-group')).toHaveCount(0); await expect(page.getByText('Nenhuma tarefa encontrada')).toBeVisible();
});
test('TKE04 recolhe, preserva o estado após renderizar e reabre', async ({ page }) => {
  await seedGroups(); await login(page); await tasksPage(page);
  const head = group(page, '1001').getByTestId('tk-group-head');
  await expect(head).toHaveAttribute('aria-expanded', 'true'); await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'false'); await expect(group(page, '1001').locator('.tk-group-rows')).toBeHidden();
  await page.locator('#task-row-3 .dt-check').click();
  await expect(head).toHaveAttribute('aria-expanded', 'false'); await expect(group(page, '1001').locator('.tk-group-rows')).toBeHidden();
  await head.click(); await expect(head).toHaveAttribute('aria-expanded', 'true'); await expect(page.locator('#task-row-1')).toBeVisible();
});
test('TKE05 interpreta todos os 22 prazos da spec', async ({ page }) => {
  await login(page);
  const cases: [string, string, string, string][] = [
    ['04/12/2026.','2026-12-10','2026-12-10','2026-12-04'],
    ['11/12/2026, condicionado ao recebimento dos materiais.','2026-12-10','2026-12-10','2026-12-11'],
    ['03/12/2026, até às 18h.','2026-12-10','2026-12-10','2026-12-03'],
    ['04/12/26','2026-12-10','2026-12-10','2026-12-04'], ['15/12','2026-12-10','2026-12-10','2026-12-15'],
    ['5/1','2026-12-20','2026-12-20','2027-01-05'], ['10 de janeiro de 2027','2026-12-10','2026-12-10','2027-01-10'],
    ['20 de dezembro','2026-12-10','2026-12-10','2026-12-20'], ['Hoje','2026-12-10','2026-12-12','2026-12-10'],
    ['amanhã','2026-12-10','2026-12-12','2026-12-11'], ['depois de amanhã','2026-12-10','2026-12-12','2026-12-12'],
    ['em 3 dias','2026-12-10','2026-12-10','2026-12-13'], ['2 semanas','2026-12-10','2026-12-10','2026-12-24'],
    ['próxima semana','2026-12-10','2026-12-10','2026-12-17'], ['sexta-feira','2026-12-10','2026-12-10','2026-12-11'],
    ['segunda','2026-12-10','2026-12-10','2026-12-14'], ['quinta','2026-12-10','2026-12-10','2026-12-17'],
    ['Semanalmente.','2026-12-10','2026-12-12','2026-12-12'], ['Diariamente.','2026-12-10','2026-12-12','2026-12-12'],
    ['','2026-12-10','2026-12-12','2026-12-12'], ['31/02/2026','2026-12-10','2026-12-12','2026-12-12'],
    ['15/12','','2026-12-12','2026-12-15'],
  ];
  for (const [due, ref, today, expected] of cases) {
    const actual = await page.evaluate(([d,r,t]) => (window as unknown as { hsPlanDueDate: (d: string, r: string, t: string) => string }).hsPlanDueDate(d,r,t), [due,ref,today] as [string,string,string]);
    expect(actual, `prazo ${due}, referência ${ref}, hoje ${today}`).toBe(expected);
  }
});
test('TKE06 cria quatro tarefas com prazo, responsável e origem', async ({ page }) => {
  await seedPlan(); await login(page); await meetingPage(page); await addAll(page);
  const tasks = await meetingTasks();
  for (const [i, date, owner] of [[0,'2026-12-04','Julia'],[1,'2026-12-18','Bruno'],[2,'2026-12-10','Julia'],[3,'2026-12-15','Bruno']] as const) {
    expect(tasks.find(t => t.fromPlanText === actions[i])).toMatchObject({ clientId, fromMeetingId: meetingId, date, owner, fromPlanText: actions[i] });
  }
});
test('TKE07 repetir ação adicionada não duplica tarefa', async ({ page }) => {
  await seedPlan(); await login(page); await meetingPage(page); await addAll(page);
  await page.locator('.hsm-item .dt-check').first().click();
  await waitCount(4); expect((await meetingTasks()).map(t => t.fromPlanText).sort()).toEqual([...actions].sort());
});
test('TKE08 excluir devolve ação ao plano e permite adicionar novamente', async ({ page }) => {
  await seedPlan(); await login(page); await meetingPage(page); await addAll(page);
  const task = (await meetingTasks()).find(t => t.fromPlanText === actions[0]); expect(task).toBeDefined();
  await tasksPage(page); await page.locator(`#task-row-${task!.id} .tk-dots`).click();
  page.once('dialog', d => { void d.accept(); }); await page.locator(`#rowmenu-${task!.id} button.danger`).click(); await waitCount(3);
  await meetingPage(page); await expect(page.locator('.hsm-item').first().locator('.dt-check')).toHaveClass(/\boff\b/);
  await expect(page.getByRole('button', { name: 'Adicionar às tarefas', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Adicionar às tarefas', exact: true }).click();
  await expect(plan(page, 'review-row')).toHaveCount(1);
  await plan(page, 'review-confirm').click(); await waitCount(4);
  expect((await meetingTasks()).filter(t => t.fromPlanText === actions[0])).toEqual([expect.objectContaining({ clientId, fromMeetingId: meetingId, date: '2026-12-04', owner: 'Julia' })]);
});
test('TKE09 renomear tarefa mantém ação adicionada', async ({ page }) => {
  await seedPlan(); await login(page); await meetingPage(page); await addAll(page);
  const task = (await meetingTasks()).find(t => t.fromPlanText === actions[0]); expect(task).toBeDefined();
  await tasksPage(page); await page.locator(`#task-row-${task!.id} .tk-main`).click();
  await page.locator('#taskTitleInput').fill('Relatório renomeado'); await page.locator('#saveTaskBtn').click();
  await expect.poll(async () => (await meetingTasks()).find(t => t.id === task!.id)?.title, { timeout: AUTH_TIMEOUT }).toBe('Relatório renomeado');
  expect((await meetingTasks()).find(t => t.id === task!.id)).toMatchObject({ clientId, fromMeetingId: meetingId, fromPlanText: actions[0], date: '2026-12-04', owner: 'Julia' });
  await meetingPage(page); await expect(page.locator('.hsm-item').first().locator('.dt-check')).not.toHaveClass(/\boff\b/);
  await expect(page.getByRole('button', { name: 'Adicionar às tarefas', exact: true })).toHaveCount(0); await waitCount(4);
});
test('TKE10 modal adiciona ação com prazo e responsável e mostra pílula', async ({ page }) => {
  await seedPlan(); await login(page); await meetingPage(page);
  await page.locator('.hsm-actions').getByRole('button', { name: 'Editar', exact: true }).click();
  const modal = page.locator('#hsMeetingModal'); await expect(modal).toBeVisible();
  await modal.locator('#hsMtPlanList').getByRole('button', { name: '＋ Tarefa' }).first().click();
  await expect(plan(page, 'review-row')).toHaveCount(1);
  await plan(page, 'review-confirm').click(); await waitCount(1);
  expect((await meetingTasks())[0]).toMatchObject({ clientId, fromMeetingId: meetingId, fromPlanText: actions[0], date: '2026-12-04', owner: 'Julia' });
  await expect(modal).toBeHidden();
  await page.locator('.hsm-actions').getByRole('button', { name: 'Editar', exact: true }).click();
  await expect(modal.locator('#hsMtPlanList').getByText('Na tarefa').first()).toBeVisible();
});
