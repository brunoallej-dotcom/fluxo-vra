import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { userByKey } from '../fixtures/users.ts';
import { loginAs } from './support/app.ts';
import { readStoredDoc, resetEmulators, seedAll } from './support/emulator.ts';
import { makeClientWithPlan, makeTask, plan, readTasks, seedClient, seedTasks } from './support/tasks.ts';

test.use({ timezoneId: 'America/Sao_Paulo' });
test.beforeEach(async ({ page }) => {
  await resetEmulators();
  await seedAll();
  await page.clock.setFixedTime(new Date('2026-12-20T12:00:00-03:00'));
  await loginAs(page, userByKey('ceo'));
});

test('PAE02 reconhece datas de transcrição', async ({ page }) => {
  const result = await page.evaluate(() => {
    const fn = (window as unknown as { hsTranscriptDate: (text: string) => string }).hsTranscriptDate;
    return ['dez. 18, 2026', '18 de dez. de 2026', '18 de dezembro de 2026', '18/12/2026', 'sem data', '31/02/2026'].map(fn);
  });
  expect(result).toEqual(['2026-12-18', '2026-12-18', '2026-12-18', '2026-12-18', '', '']);
});

test('PAE02 reconhece ano primeiro e meses em inglês só no início das dez primeiras linhas', async ({ page }) => {
  const dates = await page.evaluate(() => {
    const fn = (window as unknown as { hsTranscriptDate: (text: string) => string }).hsTranscriptDate;
    return ['Reunião 2026/12/18', '2026-12-18 - Ata', 'Dec 18, 2026', 'May 5, 2026', 'February 29, 2024',
      '2026-02-29', 'February 30, 2026', ' '.repeat(290) + '18/12/2026', ' '.repeat(291) + '18/12/2026',
      'x'.repeat(5000) + ' 18/12/2026\nJan 2, 2027', '\n'.repeat(10) + '2026-12-18'].map(fn);
  });
  expect(dates).toEqual(['2026-12-18', '2026-12-18', '2026-12-18', '2026-05-05', '2024-02-29',
    '', '', '2026-12-18', '', '2027-01-02', '']);
});

test('PAE01 gera prompt com os dados do cliente', async ({ page }) => {
  const prompt = await page.evaluate(() => (window as unknown as { hsBuildPlanPrompt: (data: object) => string }).hsBuildPlanPrompt({ name: 'Empresa Exemplo', segment: 'Varejo', date: '2026-12-20', team: ['Ana', 'Bia'], notes: 'Nota fictícia', open: [], transcript: 'Registro fictício' }));
  expect(prompt).toContain('CLIENTE: Empresa Exemplo (Varejo)\nDATA DA REUNIÃO: 20/12/2026\nNOSSA EQUIPE: Ana e Bia.');
  expect(prompt).toContain('O QUE JÁ SABEMOS DO CLIENTE\nNota fictícia');
  expect(prompt).toContain('Registro fictício');
  const spec = readFileSync('docs/specs/plano-de-acao-integrado.md', 'utf8');
  const template = spec.split('### 4.1 Prompt')[1]!.split('```text\n')[1]!.split('\n```')[0]!;
  const expected = template.replace('{nome}', 'Empresa Exemplo').replace('{segmento}', 'Varejo').replace('{DD/MM/AAAA}', '20/12/2026').replace('{nomes}', 'Ana e Bia').replace('◆ O QUE JÁ SABEMOS DO CLIENTE\n{anotações importantes}', 'O QUE JÁ SABEMOS DO CLIENTE\nNota fictícia').replace('◆ O QUE JÁ É TAREFA (não repita; só inclua se algo mudou nesta reunião)\n- {título} (responsável {nome}, prazo {DD/MM/AAAA})\n\n', '').replace('{transcrição}', 'Registro fictício');
  expect(prompt).toBe(expected);
  const noOptional = await page.evaluate(() => (window as unknown as { hsBuildPlanPrompt: (data: object) => string }).hsBuildPlanPrompt({ name: 'Empresa Exemplo', segment: '', date: '2026-12-20', team: ['Ana', 'Bia'], notes: '', open: [], transcript: 'Registro fictício' }));
  const expectedNoOptional = template.replace('{nome} ({segmento})', 'Empresa Exemplo').replace('{DD/MM/AAAA}', '20/12/2026').replace('{nomes}', 'Ana e Bia').replace('◆ O QUE JÁ SABEMOS DO CLIENTE\n{anotações importantes}\n\n', '').replace('◆ O QUE JÁ É TAREFA (não repita; só inclua se algo mudou nesta reunião)\n- {título} (responsável {nome}, prazo {DD/MM/AAAA})\n\n', '').replace('{transcrição}', 'Registro fictício');
  expect(noOptional).toBe(expectedNoOptional);
});

test('PAE03 interpreta ações e continuações', async ({ page }) => {
  const result = await page.evaluate(() => {
    const api = window as unknown as { hsPlanLines: (text: string) => unknown; hsParseAction: (text: string) => unknown };
    return { lines: api.hsPlanLines('Plano:\n1. Enviar relatório\nResponsável: Ana\nPrazo: 22/12/2026'), action: api.hsParseAction('Enviar relatório — Responsável: Ana — Prazo: 22/12/2026 (sugerido) — Pronto quando: entregue') };
  });
  expect(result.lines).toEqual({ actions: ['Enviar relatório — Responsável: Ana — Prazo: 22/12/2026'], wrongClient: false, skipped: 0 });
  expect(result.action).toMatchObject({ title: 'Enviar relatório', who: 'Ana', due: '22/12/2026 (sugerido)', doneWhen: 'entregue', suggested: true });
});

test('PAE04 detecta cliente trocado', async ({ page }) => {
  const result = await page.evaluate(() => ['CLIENTE TROCADO.', '**CLIENTE TROCADO.**', '"CLIENTE TROCADO"'].map(text => (window as unknown as { hsPlanLines: (text: string) => unknown }).hsPlanLines(text)));
  expect(result).toEqual(Array(3).fill({ actions: [], wrongClient: true, skipped: 0 }));
});

test('PAE02 e PAE04 mostram avisos no modal sem perder texto', async ({ page }) => {
  expect(userByKey('inactive').profile).toMatchObject({ name:'Pessoa Inativa', active:false });
  await seedClient(makeClientWithPlan({ id: 9101, name: 'Empresa Exemplo', meetingId: 9201, actions: ['Revisar material'] }));
  await seedTasks([]);
  await page.reload();
  await page.locator('.sidebar .nav-item[data-page="health"]').click();
  const card = page.locator('.hs-card').filter({ hasText: 'Empresa Exemplo' });
  await expect(card).toBeVisible();
  await card.click();
  await page.locator('.ul-tabs button').getByText('Reuniões', { exact: true }).click();
  await page.locator('.hsm-actions').getByRole('button', { name: 'Editar', exact: true }).click();
  const modal = page.locator('#hsMeetingModal');
  for (const [label, href] of [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app']] as const) {
    const link = modal.getByRole('link', { name: label, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener');
  }
  await modal.locator('#hsMtDate').fill('2026-12-20');
  await modal.locator('#hsMtTranscript').fill('dez. 18, 2026\nRegistro fictício');
  await expect(modal.locator('#hsMtDate')).toHaveValue('2026-12-20');
  await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: (text: string) => { (window as unknown as { copied: string }).copied = text; return Promise.resolve(); } }); });
  await modal.getByRole('button', { name: '📋 Copiar prompt' }).click();
  await expect(page.locator('.toast')).toHaveText('Prompt copiado — cole na IA que preferir');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('Registro fictício');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).not.toContain('Pessoa Inativa');
  await expect(modal.getByTestId('plan-date-hint')).toContainText('A transcrição diz 18/12/2026');
  await modal.getByTestId('plan-date-use').click();
  await expect(modal.locator('#hsMtDate')).toHaveValue('2026-12-18');
  await expect(modal.getByTestId('plan-date-hint')).toBeHidden();
  const initial = await modal.locator('#hsMtPlanList .hs-row').count();
  for (const input of ['**CLIENTE TROCADO.**', '"CLIENTE TROCADO"']) {
    await modal.locator('#hsMtPlanRaw').fill(input);
    await modal.getByRole('button', { name: '⚙ Processar plano' }).click();
    await expect(page.locator('.toast')).toContainText('A IA achou que esta transcrição não é de Empresa Exemplo');
    await expect(modal.locator('#hsMtPlanRaw')).toHaveValue(input);
    await expect(modal.locator('#hsMtPlanList .hs-row')).toHaveCount(initial);
  }
});

test('PAE03 reconhece rótulos com marcador e ações sem marcador', async ({ page }) => {
  const results = await page.evaluate(() => {
    const fn = (window as unknown as { hsPlanLines: (text: string) => unknown }).hsPlanLines;
    return [fn('1. Enviar contrato\n   - Responsável: Bruno\n   - Prazo: 22/12/2026\n2. Ligar'), fn('Enviar contrato — Responsável: Bruno — Prazo: 22/12/2026'), fn('Título\n**1. Fazer**\n**2. Fazer**')];
  });
  expect(results).toEqual([
    { actions: ['Enviar contrato — Responsável: Bruno — Prazo: 22/12/2026', 'Ligar'], wrongClient: false, skipped: 0 },
    { actions: ['Enviar contrato — Responsável: Bruno — Prazo: 22/12/2026'], wrongClient: false, skipped: 0 },
    { actions: ['Fazer'], wrongClient: false, skipped: 0 },
  ]);
});

test('PAE03 interpreta os exemplos de ações da spec', async ({ page }) => {
  const results = await page.evaluate(() => {
    const api = window as unknown as { hsParseAction: (text: string) => { title: string; who: string; due: string; doneWhen: string; client: boolean; suggested: boolean }; hsWhoKey: (text: string) => string; hsPlanDueDate: (due: string, ref: string, fallback: string) => string };
    return [
      'Enviar relatório — Responsável: Julia — Prazo: 22/12/2026 (sugerido) — Pronto quando: relatório no grupo',
      'Enviar fotos da loja — Responsável: Cliente (cobrar: Bruno) — Prazo: 21/12/2026',
      'Definir o nome do perfil — Responsável: A definir — Prazo: A definir',
      'Ajustar pós-venda - Responsável: Luiza - Prazo: 23/12/2026',
      'Revisar campanha — Responsável: Bruno — Prazo sugerido: 18/12/2026.',
    ].map(text => { const action = api.hsParseAction(text); return { title: action.title, rawWho: action.who, who: api.hsWhoKey(action.who), due: api.hsPlanDueDate(action.due, '2026-12-20', ''), client: action.client, suggested: action.suggested, doneWhen: action.doneWhen }; });
  });
  expect(results).toEqual([
    { title:'Enviar relatório', rawWho:'Julia', who:'Julia', due:'2026-12-22', client:false, suggested:true, doneWhen:'relatório no grupo' },
    { title:'Enviar fotos da loja', rawWho:'Cliente (cobrar: Bruno)', who:'Bruno', due:'2026-12-21', client:true, suggested:false, doneWhen:'' },
    { title:'Definir o nome do perfil', rawWho:'A definir', who:'', due:'', client:false, suggested:false, doneWhen:'' },
    { title:'Ajustar pós-venda', rawWho:'Luiza', who:'', due:'2026-12-23', client:false, suggested:false, doneWhen:'' },
    { title:'Revisar campanha', rawWho:'Bruno', who:'Bruno', due:'2026-12-18', client:false, suggested:false, doneWhen:'' },
  ]);
});

test('PAE03 mantém os rótulos da ação após texto solto ou detalhes sem numeração', async ({ page }) => {
  const actions = await page.evaluate(() => {
    const fn = (window as unknown as { hsPlanLines: (text: string) => { actions: string[] } }).hsPlanLines;
    return ['Confirmar o valor combinado antes.', 'Detalhes:', '- Detalhes:', 'Outro título'].map(line =>
      fn('1. Enviar contrato\n   ' + line + '\n   - Responsável: Bruno\n   - Prazo: 22/12/2026\n2. Ligar — Responsável: Julia').actions);
  });
  expect(actions).toEqual(Array(4).fill(['Enviar contrato — Responsável: Bruno — Prazo: 22/12/2026', 'Ligar — Responsável: Julia']));
});

test('PAE03 título com # ou item numerado terminado em dois-pontos encerra a ação anterior', async ({ page }) => {
  const actions = await page.evaluate(() => {
    const fn = (window as unknown as { hsPlanLines: (text: string) => { actions: string[] } }).hsPlanLines;
    return ['3. Alinhar com o cliente:', '3) Alinhar com o cliente:', '# Outra seção'].map(line => {
      const text = '2. Ligar — Responsável: Julia\n' + line + '\nResponsável: Bruno';
      return [fn(text).actions, fn(text + '\n4. Enviar fotos\nPrazo: amanhã').actions];
    });
  });
  expect(actions).toEqual(Array(3).fill([['Ligar — Responsável: Julia'], ['Ligar — Responsável: Julia', 'Enviar fotos — Prazo: amanhã']]));
});

test('PAE03 limita ações e ignora duplicatas', async ({ page }) => {
  const result = await page.evaluate(() => {
    const fn = (window as unknown as { hsPlanLines: (text: string) => { actions: string[]; skipped: number } }).hsPlanLines;
    const text = Array.from({ length: 41 }, (_, i) => `${i + 1}. Ação ${i}`).join('\n');
    return { many: fn(text), long: fn('1. ' + 'a'.repeat(1001)), repeated: fn('1. Fazer\n2. Fazer') };
  });
  expect(result.many.actions).toHaveLength(40);
  expect(result.many.skipped).toBe(1);
  expect(result.long.skipped).toBe(1);
  expect(result.repeated.actions).toEqual(['Fazer']);
});

const clientId = 9301, meetingId = 9401;
const first = 'Enviar fotos — Responsável: Cliente (cobrar: Júlia) — Prazo: amanhã (sugerido) — Pronto quando: fotos no grupo — Loja norte — Álbum 2';
const second = 'Revisar fotos — Responsável: Bruno — Prazo: 20/12/2026';
const nav = (page: Page, name: string) => page.locator('.sidebar .nav-item[data-page="' + name + '"]').click();
async function openMeetings(page: Page, actions?: string[]) {
  await seedTasks([]);
  await seedClient(makeClientWithPlan({ id: clientId, name: 'Loja Aurora', meetingId, meetingDate: '2026-12-18', actions }));
  await page.reload();
  await nav(page, 'health');
  await page.locator('.hs-card').filter({ hasText: 'Loja Aurora' }).click();
  await page.locator('.ul-tabs button').getByText('Reuniões', { exact: true }).click();
}
async function processPlan(page: Page, actions: string[], transcript = 'Registro da loja') {
  await openMeetings(page);
  await page.getByRole('button', { name: '＋ Nova reunião', exact: true }).click();
  await page.locator('#hsMtDate').fill('2026-12-18');
  await page.locator('#hsMtTitle').fill('Fotos de dezembro');
  await page.locator('#hsMtTranscript').fill(transcript);
  await page.locator('#hsMtPlanRaw').fill(actions.map((text, i) => (i + 1) + '. ' + text).join('\n'));
  await page.getByRole('button', { name: '⚙ Processar plano' }).click();
  await expect(plan(page, 'review-modal')).toBeVisible();
}
async function storedMeetings() {
  const doc = await readStoredDoc('fluxo_clients/' + clientId);
  return (JSON.parse(doc!.data) as ReturnType<typeof makeClientWithPlan>).meetings;
}

test('PAE05 confere a reunião e cria tarefas com os campos revisados', async ({ page }) => {
  await processPlan(page, [first, second]);
  const head = plan(page, 'review-head'), row = plan(page, 'review-row').first();
  await expect(head).toContainText('Loja Aurora');
  await expect(head).toContainText('2 ações da reunião de 18 dez 2026');
  await expect(row.getByTestId('review-include')).toBeChecked();
  await expect(row.getByTestId('review-title')).toHaveValue('Enviar fotos');
  await expect(row.getByTestId('review-owner')).toHaveValue('Julia');
  await expect(row.getByTestId('review-owner')).not.toContainText('Pessoa Inativa');
  await expect(row.getByTestId('review-date')).toHaveValue('2026-12-19');
  await expect(row.getByTestId('review-client')).toBeChecked();
  await expect(row).toContainText('Pronto quando: fotos no grupo');
  await expect(row).toContainText('prazo sugerido pela IA');
  const late = row.locator('.hs-review-late.hs-pill.risk');
  await expect(late).toHaveText('Prazo já passou');
  await expect(late).toBeVisible();
  await row.getByTestId('review-date').fill('2026-12-20');
  await expect(late).toBeHidden();
  await row.getByTestId('review-date').fill('2026-12-19');
  await expect(late).toBeVisible();
  await expect(plan(page, 'review-client').last()).not.toBeChecked();
  await row.getByTestId('review-title').fill('Cobrar as fotos');
  await expect(plan(page, 'review-confirm')).toHaveText('Criar 2 tarefas');
  await plan(page, 'review-confirm').click();
  await expect(page.locator('.toast')).toHaveText('2 tarefas criadas');
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect(page.locator('#hsMeetingModal')).toBeHidden();
  await expect(page.locator('.hsm-head h2')).toHaveText('Fotos de dezembro');
  await expect.poll(storedMeetings).toHaveLength(1);
  const [meeting] = await storedMeetings();
  expect(meeting).toMatchObject({ date: '2026-12-18', title: 'Fotos de dezembro', transcript: 'Registro da loja',
    actionPlan: [{ text: first, added: true }, { text: second, added: true }] });
  await expect.poll(readTasks).toHaveLength(2);
  const tasks = await readTasks();
  const taskDoc = await readStoredDoc('fluxo/tasks'), clientDoc = await readStoredDoc('fluxo_clients/' + clientId);
  expect(taskDoc!.updatedBy).toBe(userByKey('ceo').uid);
  expect(clientDoc!.updatedBy).toBe(userByKey('ceo').uid);
  expect(taskDoc!.updatedAt).toBe(clientDoc!.updatedAt);
  const common = { clientId, fromMeetingId: meeting!.id, category: 'Sucesso do Cliente', priority: 'medium', done: false, time: '', duration: '' };
  expect(tasks[0]).toMatchObject({ ...common, title: 'Cobrar as fotos', desc: 'Pronto quando: fotos no grupo\nLoja norte\nÁlbum 2',
    date: '2026-12-19', owner: 'Julia', fromPlanText: first, waitingClient: true });
  expect(tasks[1]).toMatchObject({ ...common, title: 'Revisar fotos', desc: '', date: '2026-12-20', owner: 'Bruno', fromPlanText: second });
  expect(tasks[1]).not.toHaveProperty('waitingClient');
});

test('PAE06 destaca e foca os campos em branco antes de gravar qualquer ação', async ({ page }) => {
  await processPlan(page, ['Conferir — Responsável: Dra. Lua — Prazo: A definir', first, second]);
  const owner = plan(page, 'review-owner').first(), date = plan(page, 'review-date').first(), title = plan(page, 'review-title').nth(1);
  await expect(owner).toHaveValue('');
  await expect(date).toHaveValue('');
  await expect(plan(page, 'review-row').first()).toContainText('A IA escreveu: Dra. Lua');
  await title.fill('  ');
  await plan(page, 'review-confirm').click();
  await expect(owner).toBeFocused();
  for (const input of [owner, date, title]) await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(plan(page, 'review-error')).toHaveAttribute('role', 'alert');
  await expect(plan(page, 'review-error')).toContainText('2 ações');
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
  await owner.selectOption('Julia');
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await date.fill('2026-12-22');
  await title.fill('Solicitar fotos');
  await plan(page, 'review-confirm').press('Enter');
  await expect.poll(readTasks).toHaveLength(3);
  expect((await readTasks())[0]).toMatchObject({ owner: 'Julia', date: '2026-12-22' });
});

test('PAE07 cancelar preserva o rascunho e a bolinha inclui a ação deixada para depois', async ({ page }) => {
  await processPlan(page, [first, second]);
  await page.mouse.click(3, 3);
  await expect(plan(page, 'review-modal')).toBeVisible();
  await plan(page, 'review-cancel').click();
  await expect(page.locator('#hsMtPlanList .hs-row')).toHaveCount(2);
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
  await page.locator('#hsMtTldv').fill('link inválido');
  const addAll = page.getByRole('button', { name: '＋ Adicionar todos às tarefas' });
  await addAll.click();
  await expect(page.locator('.toast.warning')).toContainText('TLDV');
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect(page.locator('#hsMtPlanList .hs-row')).toHaveCount(2);
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
  await page.locator('#hsMtTldv').fill('https://example.org/reuniao');
  await addAll.click();
  await plan(page, 'review-include').last().uncheck();
  await expect(plan(page, 'review-confirm')).toHaveText('Criar 1 tarefa');
  await plan(page, 'review-confirm').click();
  await expect(page.locator('.toast')).toHaveText('1 tarefa criada');
  await expect.poll(readTasks).toHaveLength(1);
  await expect.poll(storedMeetings).toHaveLength(1);
  expect((await storedMeetings())[0]).toMatchObject({ tldvUrl: 'https://example.org/reuniao',
    actionPlan: [{ text: first, added: true }, { text: second, added: false }] });
  const circle = page.locator('.hsm-item .dt-check.off');
  await circle.click();
  await expect(plan(page, 'review-row')).toHaveCount(1);
  await plan(page, 'review-cancel').click();
  await expect(plan(page, 'review-modal')).toBeHidden();
  expect(await readTasks()).toHaveLength(1);
  await circle.click();
  await plan(page, 'review-confirm').click();
  await expect.poll(readTasks).toHaveLength(2);
  expect((await readTasks())[1]!.fromPlanText).toBe(second);
  await page.locator('.hsm-item .dt-check').first().click();
  await expect.poll(async () => (await readTasks())[0]!.done).toBe(true);
  await page.locator('.hsm-actions').getByText('Editar').click();
  const dialog = page.waitForEvent('dialog');
  const deletion = page.locator('#hsMtDeleteBtn').click();
  const prompt = await dialog;
  const message = prompt.message();
  await prompt.accept();
  await deletion;
  expect(message).toContain('1 tarefa pendente');
  await expect.poll(storedMeetings).toEqual([]);
  expect(await readTasks()).toHaveLength(2);
});

test('PAE07 Esc confirma o descarte só após edição e Cancelar fecha direto', async ({ page }) => {
  await processPlan(page, [second]);
  const prompts: string[] = [];
  page.on('dialog', async dialog => {
    prompts.push(dialog.message());
    if (prompts.length === 1) await dialog.dismiss();
    else await dialog.accept();
  });
  const review = plan(page, 'review-modal'), add = page.getByRole('button', { name: '＋ Tarefa', exact: true });
  await page.keyboard.press('Escape');
  await expect(review).toBeHidden();
  expect(prompts).toEqual([]);
  await add.click();
  await plan(page, 'review-title').fill('Novo título');
  await page.keyboard.press('Escape');
  await expect.poll(() => prompts).toEqual(['Descartar o que você conferiu?']);
  await expect(review).toBeVisible();
  await expect(plan(page, 'review-title')).toHaveValue('Novo título');
  await page.keyboard.press('Escape');
  await expect(review).toBeHidden();
  expect(prompts).toEqual(Array(2).fill('Descartar o que você conferiu?'));
  await add.click();
  await plan(page, 'review-client').check();
  await plan(page, 'review-cancel').click();
  await expect(review).toBeHidden();
  expect(prompts).toHaveLength(2);
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
});

test('PAE07 sair da conta fecha a conferência e descarta o rascunho', async ({ page }) => {
  await processPlan(page, [second]);
  await plan(page, 'review-title').fill('Rascunho local');
  await page.evaluate('logout(false)');
  await expect(page.getByTestId('login-screen')).toBeVisible();
  const review = plan(page, 'review-modal');
  await expect(review).not.toHaveAttribute('open');
  await expect(review).not.toHaveClass(/\bopen\b/);
  expect(await page.evaluate('hsReview === null')).toBe(true);
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
});

test('PAE05 cria todas as tarefas pelo teclado com Tab e Enter', async ({ page }) => {
  await openMeetings(page, [first, second]);
  await page.getByRole('button', { name: 'Adicionar às tarefas', exact: true }).press('Enter');
  await expect(plan(page, 'review-include').first()).toBeFocused();
  const confirm = plan(page, 'review-confirm');
  for (let i = 0; i < 30 && !(await confirm.evaluate(el => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect.poll(async () => (await readTasks()).map(t => t.fromPlanText)).toEqual([first, second]);
});

test('PAE08 mostra avisos dentro do diálogo aberto e volta ao corpo ao fechar', async ({ page }) => {
  await processPlan(page, [second]);
  await page.evaluate("toast('Aviso de teste', 'warning')");
  await expect(plan(page, 'review-modal').locator('.toast.warning')).toHaveText('Aviso de teste');
  await plan(page, 'review-cancel').click();
  await page.evaluate("toast('Fora da conferência')");
  await expect(page.locator('body > .toast')).toHaveText('Fora da conferência');
});

test('PAE08 não mantém conferência ativa se o navegador recusar showModal', async ({ page }) => {
  await openMeetings(page, [second]);
  await plan(page, 'review-modal').evaluate((dialog: HTMLDialogElement) => dialog.show());
  // Um diálogo já aberto sem modalidade não pode ser aberto de novo como modal.
  await page.evaluate('try { hsAddPlanTaskInline(9401, -1) } catch (e) { if (e.name !== "InvalidStateError") throw e }');
  expect(await page.evaluate('hsReview === null')).toBe(true);
});

test('PAE08 avisa quando o emulador recusa o lote de reunião e tarefas', async ({ page }) => {
  await processPlan(page, [second]);
  // Força o emulador a rejeitar updatedAt e o SDK a desfazer o lote otimista.
  await page.evaluate(() => {
    const fb = (window as unknown as { _fb: { serverTimestamp: () => unknown } })._fb;
    fb.serverTimestamp = () => null;
  });
  await plan(page, 'review-confirm').click();
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect(page.locator('.toast.warning')).toHaveText('As tarefas não foram salvas. Confira a conexão e tente de novo.');
  await expect(page.locator('.hsm-head')).toHaveCount(0);
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
});

test('PAE08 aguarda as duas cargas e não duplica com atualização remota e clique duplo', async ({ page }) => {
  await openMeetings(page, [first, second]);
  await page.getByRole('button', { name: 'Adicionar às tarefas', exact: true }).click();
  await expect(plan(page, 'review-row')).toHaveCount(2);
  for (const flag of ['_tasksLoaded', '_clientsLoaded']) {
    await page.evaluate(flag + ' = false');
    await plan(page, 'review-confirm').click();
    await expect(plan(page, 'review-error')).not.toBeEmpty();
    await expect(plan(page, 'review-modal')).toBeVisible();
    expect(await readTasks()).toEqual([]);
    expect((await storedMeetings())[0]!.actionPlan.every(p => !p.added)).toBe(true);
    await page.evaluate(flag + ' = true');
  }
  const remote = makeTask({ id: 78, title: 'Outra sessão', clientId, fromMeetingId: meetingId, fromPlanText: first });
  await seedTasks([remote]);
  await expect(page.locator('.hsm-item .dt-check.off')).toHaveCount(1);
  await plan(page, 'review-confirm').evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
  await expect(page.locator('.toast')).toHaveText('1 tarefa criada');
  await expect.poll(readTasks).toHaveLength(2);
  expect(await readTasks()).toEqual([remote, expect.objectContaining({ fromPlanText: second })]);
});

test('PAE08 informa quando outra sessão já adicionou todas as ações', async ({ page }) => {
  await openMeetings(page, [first, second]);
  await page.getByRole('button', { name: 'Adicionar às tarefas', exact: true }).click();
  await expect(plan(page, 'review-row')).toHaveCount(2);
  const remote = [first, second].map((text, i) => makeTask({
    id: 80 + i, title: 'Ação remota ' + i, clientId, fromMeetingId: meetingId, fromPlanText: text,
  }));
  await seedTasks(remote);
  await expect(page.locator('.hsm-item .dt-check:not(.off)')).toHaveCount(2);
  await plan(page, 'review-confirm').click();
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect(page.locator('.toast.info')).toHaveText('Todas as ações já estão nas tarefas');
  expect(await readTasks()).toEqual(remote);
});

test('PAE08 ao excluir reunião sem pendências faz só a pergunta de exclusão', async ({ page }) => {
  await openMeetings(page, [second]);
  const done = makeTask({ id: 82, title: 'Fotos revisadas', clientId, fromMeetingId: meetingId, fromPlanText: second, done: true });
  await seedTasks([done]);
  await expect(page.locator('.hsm-item .dt-check.done')).toBeVisible();
  await page.locator('.hsm-actions').getByText('Editar').click();
  const dialog = page.waitForEvent('dialog');
  const deletion = page.locator('#hsMtDeleteBtn').click();
  const prompt = await dialog;
  const message = prompt.message();
  await prompt.accept();
  await deletion;
  expect(message).toBe('Excluir esta reunião?');
  await expect.poll(storedMeetings).toEqual([]);
  expect(await readTasks()).toEqual([done]);
});

test('PAE08 consulta o cliente novamente e bloqueia a gravação se ele sumiu', async ({ page }) => {
  await processPlan(page, [second]);
  await page.evaluate('clients = []');
  await plan(page, 'review-confirm').click();
  await expect(plan(page, 'review-error')).toHaveText('Este cliente não existe mais');
  await expect(plan(page, 'review-modal')).toBeVisible();
  expect(await storedMeetings()).toEqual([]);
  expect(await readTasks()).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(plan(page, 'review-modal')).toBeHidden();
  await expect(page.locator('#hsMeetingModal')).toBeVisible();
});

test('PAE09 exibe o selo só em pendências e permite corrigir a dependência no modal', async ({ page }) => {
  await processPlan(page, [second]);
  await plan(page, 'review-client').check();
  await plan(page, 'review-confirm').click();
  await expect.poll(readTasks).toHaveLength(1);
  const badge = (name: string) => page.locator('#page-' + name).getByTestId('task-waiting');
  await page.locator('.ul-tabs button').getByText('Tarefas & Notas').click();
  await expect(badge('health')).toHaveText('Aguardando cliente');
  await nav(page, 'dashboard');
  await expect(badge('dashboard')).toBeVisible();
  await nav(page, 'tarefas');
  await expect(badge('tarefas')).toBeVisible();
  const row = page.locator('.tk-row').filter({ hasText: 'Revisar fotos' });
  await row.locator('.dt-check').click();
  await expect(badge('tarefas')).toHaveCount(0);
  await row.locator('.dt-check').click();
  await expect(badge('tarefas')).toBeVisible();
  const input = plan(page, 'task-waiting-input'), client = page.locator('#taskClientInput');
  for (const state of ['off', 'on', 'remove']) {
    await row.locator('.tk-main').click();
    await expect(input).toBeChecked({ checked: state !== 'on' });
    if (state === 'remove') {
      await client.selectOption('');
      await expect(input).toBeHidden();
    } else await input.setChecked(state === 'on');
    await page.locator('#saveTaskBtn').click();
    await expect.poll(async () => 'waitingClient' in (await readTasks())[0]!).toBe(state === 'on');
  }
  expect((await readTasks())[0]!.clientId).toBeNull();
  await page.locator('#topAction').click();
  await expect(input).toBeHidden();
  await client.selectOption(String(clientId));
  await expect(input).not.toBeChecked();
  await input.check();
  await page.locator('#taskTitleInput').fill('Solicitar retorno');
  await page.locator('#saveTaskBtn').click();
  await expect.poll(readTasks).toHaveLength(2);
  expect((await readTasks())[1]).toMatchObject({ clientId, waitingClient: true });
  await page.locator('#topAction').click();
  await expect(input).toBeHidden();
  await client.selectOption(String(clientId));
  await expect(input).not.toBeChecked();
});

test('PAE10 mantém HTML como texto na conferência, reunião e tarefas, inclusive a 360 px', async ({ page }) => {
  const html = '"><img data-plan-test src=x onerror="document.body.dataset.injected=1">';
  await processPlan(page, [html + ' — Responsável: ' + html + ' — Prazo: 20/12/2026 — Pronto quando: ' + html], html);
  await expect(plan(page, 'review-title')).toHaveValue(html);
  await expect(plan(page, 'review-row')).toContainText('A IA escreveu: ' + html);
  await expect(plan(page, 'review-row')).toContainText('Pronto quando: ' + html);
  await page.setViewportSize({ width: 360, height: 720 });
  await page.evaluate("document.documentElement.dataset.theme = 'dark'");
  await expect(plan(page, 'review-date')).toHaveCSS('color-scheme', 'dark');
  const modal = plan(page, 'review-modal').locator('.modal');
  expect(await modal.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= 360)).toBe(true);
  expect(await page.locator('#hsReviewRows').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await plan(page, 'review-owner').selectOption('Bruno');
  await plan(page, 'review-confirm').click();
  await expect(page.locator('.hsm-transcript')).toHaveText(html);
  await expect(page.locator('.hsm-title')).toHaveText(html);
  await expect(page.locator('.hsm-sub')).toContainText(html);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator('.ul-tabs button').getByText('Tarefas & Notas').click();
  await expect(page.locator('#healthContent .hs-row .grow')).toContainText(html);
  await nav(page, 'tarefas');
  await expect(page.locator('.tk-title')).toHaveText(html);
  await nav(page, 'dashboard');
  await expect(page.locator('.dt-title')).toHaveText(html);
  await expect(page.locator('img[data-plan-test], body[data-injected]')).toHaveCount(0);
});
