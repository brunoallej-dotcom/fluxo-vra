import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { userByKey } from '../fixtures/users.ts';
import { loginAs } from './support/app.ts';
import { resetEmulators, seedAll } from './support/emulator.ts';
import { makeClientWithPlan, seedClient, seedTasks } from './support/tasks.ts';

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

test('PAE01 gera prompt com os dados do cliente', async ({ page }) => {
  const prompt = await page.evaluate(() => (window as unknown as { hsBuildPlanPrompt: (data: object) => string }).hsBuildPlanPrompt({ name: 'Empresa Exemplo', segment: 'Varejo', date: '2026-12-20', team: ['Ana', 'Bia'], notes: 'Nota fictícia', open: [], transcript: 'Registro fictício' }));
  expect(prompt).toContain('CLIENTE: Empresa Exemplo (Varejo)\nDATA DA REUNIÃO: 20/12/2026\nNOSSA EQUIPE: Ana e Bia.');
  expect(prompt).toContain('O QUE JÁ SABEMOS DO CLIENTE\nNota fictícia');
  expect(prompt).toContain('Registro fictício');
  const spec = readFileSync('docs/specs/plano-de-acao-integrado.md', 'utf8');
  const template = spec.split('### 4.1 Prompt')[1]!.split('```text\n')[1]!.split('\n```')[0]!;
  const expected = template.replace('{nome}', 'Empresa Exemplo').replace('{segmento}', 'Varejo').replace('{DD/MM/AAAA}', '20/12/2026').replace('{nomes}', 'Ana e Bia').replace('◆ O QUE JÁ SABEMOS DO CLIENTE\n{anotações importantes}', 'O QUE JÁ SABEMOS DO CLIENTE\nNota fictícia').replace('◆ O QUE JÁ É TAREFA (não repita; só inclua se algo mudou nesta reunião)\n- {título} (responsável {nome}, prazo {DD/MM/AAAA})\n\n', '').replace('{transcrição}', 'Registro fictício');
  expect(prompt).toBe(expected);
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
  const result = await page.evaluate(() => (window as unknown as { hsPlanLines: (text: string) => unknown }).hsPlanLines('CLIENTE TROCADO.'));
  expect(result).toEqual({ actions: [], wrongClient: true, skipped: 0 });
});

test('PAE02 e PAE04 mostram avisos no modal sem perder texto', async ({ page }) => {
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
  await modal.locator('#hsMtTranscript').fill('18/12/2026\nRegistro fictício');
  await page.evaluate(() => { Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: (text: string) => { (window as unknown as { copied: string }).copied = text; return Promise.resolve(); } }); });
  await modal.getByRole('button', { name: '📋 Copiar prompt' }).click();
  await expect(page.locator('.toast')).toHaveText('Prompt copiado — cole na IA que preferir');
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain('Registro fictício');
  await expect(modal.getByTestId('plan-date-hint')).toContainText('A transcrição diz 18/12/2026');
  await modal.getByTestId('plan-date-use').click();
  await expect(modal.locator('#hsMtDate')).toHaveValue('2026-12-18');
  await expect(modal.getByTestId('plan-date-hint')).toBeHidden();
  await modal.locator('#hsMtPlanRaw').fill('CLIENTE TROCADO.');
  await modal.getByRole('button', { name: '⚙ Processar plano' }).click();
  await expect(page.locator('.toast')).toContainText('A IA achou que esta transcrição não é de Empresa Exemplo');
  await expect(modal.locator('#hsMtPlanRaw')).toHaveValue('CLIENTE TROCADO.');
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
