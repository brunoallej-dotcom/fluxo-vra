// SE01–SE15: testes de aceitação escritos antes da tela Social Media.
import { expect, test, type Page, type Browser, type Locator } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, loginInFreshContext } from './support/app.ts';
import { resetEmulators, seedAll, seedStoredDoc } from './support/emulator.ts';
import { sm, readSocial, listSocial, localDate, ddmm, type Post, type Review, type SocialTestId } from './support/social.ts';

const timeout = AUTH_TIMEOUT;
const id = '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b30';
const title = 'Post de teste Social';
test.use({ actionTimeout: timeout, navigationTimeout: 15_000 });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); });
const post = (stage = 'script', needsChanges = false) => ({ id, title, brand: 'vra', networks: ['instagram'], format: 'reels', publishDate: localDate(10), publishTime: '', owner: 'Vinicius', stage, revision: 1, needsChanges, script: '', caption: 'Legenda inicial', fileUrl: '', materials: [], createdAt: localDate(), createdBy: 'Vinicius', stageChangedAt: localDate(), publishedAt: null });
async function seedPost(stage = 'script', needsChanges = false): Promise<void> { await seedStoredDoc(`fluxo_sm_posts/${id}`, post(stage, needsChanges)); }
async function seedReview(status: 'approved' | 'changes_requested'): Promise<void> { await seedStoredDoc(`fluxo_sm_reviews/${id}`, { postId: id, status, revision: 1, decidedBy: 'Bruno', decidedAt: localDate(), comment: status === 'changes_requested' ? 'Ajuste a legenda' : '', history: [] }); }
async function openSocial(page: Page, key: 'staff' | 'ceo' | 'ceo2' = 'staff'): Promise<void> {
  await loginAs(page, userByKey(key));
  await expect(sm(page, 'nav-social')).toBeVisible({ timeout });
  await sm(page, 'nav-social').click();
  await expect(sm(page, 'sm-board')).toBeVisible({ timeout });
}
async function openSecond(browser: Browser, baseURL: string | undefined, key: 'ceo' | 'ceo2' = 'ceo') { return loginInFreshContext(browser, baseURL, userByKey(key)); }
const card = (page: Page, name = title) => sm(page, 'sm-card').filter({ hasText: name });
async function createPost(page: Page, name = title): Promise<string> {
  await sm(page, 'sm-new').click();
  await sm(page, 'sm-title').fill(name);
  await sm(page, 'sm-brand').selectOption('vra');
  await sm(page, 'sm-publish-date').fill(localDate(10));
  await sm(page, 'sm-save').click();
  const item = card(page, name); await expect(item).toBeVisible({ timeout });
  const postId = await item.getAttribute('data-post-id'); expect(postId).toBeTruthy(); return postId!;
}
async function waitPost(postId: string, predicate: (p: Post | undefined) => boolean): Promise<void> {
  await expect.poll(async () => predicate((await readSocial<Post>('fluxo_sm_posts', postId))?.data), { timeout }).toBe(true);
}
async function waitReview(postId: string, predicate: (r: Review | undefined) => boolean): Promise<void> {
  await expect.poll(async () => predicate((await readSocial<Review>('fluxo_sm_reviews', postId))?.data), { timeout }).toBe(true);
}
async function drag(page: Page, from: Locator, to: Locator, success: () => Promise<boolean>): Promise<void> {
  await from.dragTo(to);
  if (!(await success())) {
    const a = await from.boundingBox(), b = await to.boundingBox();
    if (!a || !b) throw new Error('cartão ou coluna sem área para arrastar');
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 }); await page.mouse.up();
  }
}
async function send(page: Page): Promise<void> { await card(page).click(); await sm(page, 'sm-send-review').click(); }
async function openQueue(page: Page): Promise<void> { await sm(page, 'nav-sm-approval').click(); await expect(sm(page, 'sm-queue')).toBeVisible({ timeout }); }

test('SE01 navegação para equipe e CEO', async ({ page, browser, baseURL }) => {
  await openSocial(page);
  const nav = sm(page, 'nav-social');
  expect(await nav.evaluate(el => el.previousElementSibling?.textContent)).toContain('Kanban Comercial');
  await expect(sm(page, 'nav-sm-approval')).toBeHidden({ timeout });
  const ceo = await openSecond(browser, baseURL);
  try { await expect(sm(ceo.page, 'nav-social')).toBeVisible({ timeout }); await expect(sm(ceo.page, 'nav-sm-approval')).toBeVisible({ timeout }); expect(await sm(ceo.page, 'nav-social').evaluate(el => el.previousElementSibling?.textContent)).toContain('Kanban Comercial'); } finally { await ceo.close(); }
});

test('SE02 cria post e prazo de roteiro', async ({ page }) => {
  await openSocial(page); const postId = await createPost(page);
  await expect(sm(page, 'sm-col-script').getByTestId('sm-card').filter({ hasText: title }).getByTestId('sm-due')).toContainText(`Roteiro até ${ddmm(localDate(3))}`, { timeout });
  await waitPost(postId, p => p?.stage === 'script' && p.revision === 1);
  expect((await readSocial<Post>('fluxo_sm_posts', postId))?.updatedBy).toBe(userByKey('staff').uid);
});

test('SE03 título e rede obrigatórios', async ({ page }) => {
  await openSocial(page); await sm(page, 'sm-new').click(); await sm(page, 'sm-save').click();
  await expect(sm(page, 'sm-error')).toHaveText('Informe o título do post.', { timeout });
  await sm(page, 'sm-title').fill(title); await sm(page, 'sm-brand').selectOption('vra'); await sm(page, 'sm-publish-date').fill(localDate(10));
  await sm(page, 'sm-networks').locator('input[value="instagram"]').uncheck(); await sm(page, 'sm-save').click();
  await expect(sm(page, 'sm-error')).toHaveText('Escolha pelo menos uma rede.', { timeout }); expect(await listSocial<Post>('fluxo_sm_posts')).toEqual([]);
});

test('SE04 arrasta Roteiro para Produção', async ({ page }) => {
  await seedPost(); await page.setViewportSize({ width: 1920, height: 1080 }); await openSocial(page);
  await drag(page, card(page), sm(page, 'sm-col-production'), async () => (await readSocial<Post>('fluxo_sm_posts', id))?.data.stage === 'production');
  await waitPost(id, p => p?.stage === 'production' && p.stageChangedAt === localDate());
});

test('SE05 material pendente e recebido', async ({ page }) => {
  await seedPost(); await openSocial(page); await card(page).click();
  await sm(page, 'sm-material-what').fill('Fotos do produto'); await sm(page, 'sm-material-date').fill(localDate(2)); await sm(page, 'sm-material-add').click(); await sm(page, 'sm-save').click();
  await expect(card(page).getByTestId('sm-badge-waiting')).toContainText('1', { timeout });
  await card(page).click(); await sm(page, 'sm-material').getByTestId('sm-material-received').click(); await sm(page, 'sm-save').click();
  await expect(card(page).getByTestId('sm-badge-waiting')).toHaveCount(0, { timeout }); await waitPost(id, p => p?.materials.some(m => m.what === 'Fotos do produto' && m.receivedAt === localDate()) ?? false);
});

test('SE06 copia cobrança de material', async ({ page, context, baseURL }) => {
  await seedPost(); await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL! }); await openSocial(page); await card(page).click();
  await sm(page, 'sm-material-what').fill('Fotos do produto'); await sm(page, 'sm-material-date').fill(localDate(2)); await sm(page, 'sm-material-add').click(); await sm(page, 'sm-copy-request').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText()); expect(copied).toContain('VRA'); expect(copied).toContain('Fotos do produto'); expect(copied).toContain(ddmm(localDate(2))); expect(copied).toContain(title);
  await expect(page.getByText('Cobrança copiada')).toBeVisible({ timeout });
});

test('SE07 envio aparece na fila e contador em outra sessão', async ({ page, browser, baseURL }) => {
  await seedPost(); await openSocial(page); const ceo = await openSecond(browser, baseURL);
  try { await send(page); await expect(sm(ceo.page, 'sm-approval-badge')).toHaveText('1', { timeout }); await openQueue(ceo.page); await expect(sm(ceo.page, 'sm-queue-item').filter({ hasText: title })).toBeVisible({ timeout }); } finally { await ceo.close(); }
});

test('SE08 CEO pede ajuste e equipe recebe comentário', async ({ page, browser, baseURL }) => {
  await seedPost('review'); await openSocial(page); const ceo = await openSecond(browser, baseURL);
  try { await openQueue(ceo.page); await sm(ceo.page, 'sm-queue-item').filter({ hasText: title }).getByTestId('sm-queue-changes').click(); await sm(ceo.page, 'sm-changes-comment').fill('Ajuste a legenda'); await sm(ceo.page, 'sm-changes-confirm').click();
    await expect(sm(page, 'sm-col-editing').getByTestId('sm-card').filter({ hasText: title }).getByTestId('sm-badge-changes')).toBeVisible({ timeout }); await card(page).click(); await expect(sm(page, 'sm-review-status')).toContainText('Ajuste a legenda', { timeout });
    await waitReview(id, r => r?.status === 'changes_requested'); expect((await readSocial<Review>('fluxo_sm_reviews', id))?.updatedBy).toBe(userByKey('ceo').uid);
  } finally { await ceo.close(); }
});

test('SE09 equipe reenvia e CEO aprova versão atual', async ({ page, browser, baseURL }) => {
  await seedPost('editing', true); await seedReview('changes_requested'); await openSocial(page); const ceo = await openSecond(browser, baseURL);
  try { await send(page); await openQueue(ceo.page); await sm(ceo.page, 'sm-queue-item').filter({ hasText: title }).getByTestId('sm-queue-approve').click();
    await expect(sm(page, 'sm-col-approved').getByTestId('sm-card').filter({ hasText: title })).toBeVisible({ timeout }); await waitReview(id, r => r?.status === 'approved' && r.revision === 1);
    await expect.poll(async () => (await sm(ceo.page, 'sm-approval-badge').count()) ? (await sm(ceo.page, 'sm-approval-badge').innerText()).trim() : '', { timeout }).toMatch(/^(0)?$/);
  } finally { await ceo.close(); }
});

test('SE10 alteração de conteúdo aprovado exige nova aprovação', async ({ page, browser, baseURL }) => {
  await seedPost('review'); await seedReview('approved'); await openSocial(page); const ceo = await openSecond(browser, baseURL);
  try { await card(page).click(); await sm(page, 'sm-caption').fill('Legenda alterada'); page.once('dialog', d => { void d.accept(); }); await sm(page, 'sm-save').click();
    await waitPost(id, p => p?.stage === 'review' && p.revision === 2); await expect(sm(page, 'sm-col-review').getByTestId('sm-card').filter({ hasText: title })).toBeVisible({ timeout }); await openQueue(ceo.page); await expect(sm(ceo.page, 'sm-queue-item').filter({ hasText: title })).toBeVisible({ timeout });
  } finally { await ceo.close(); }
});

test('SE11 equipe não aprova ao arrastar', async ({ page }) => {
  await seedPost(); await page.setViewportSize({ width: 1920, height: 1080 }); await openSocial(page);
  const before = await readSocial<Post>('fluxo_sm_posts', id);
  await drag(page, card(page), sm(page, 'sm-col-approved'), async () => (await page.getByText('Só um CEO aprova posts.').count()) > 0);
  await expect(page.getByText('Só um CEO aprova posts.')).toBeVisible({ timeout }); expect(await readSocial<Post>('fluxo_sm_posts', id)).toEqual(before); expect(await readSocial<Review>('fluxo_sm_reviews', id)).toBeNull();
  await card(page).click(); await expect(sm(page, 'sm-approve')).toBeHidden({ timeout }); await expect(sm(page, 'sm-request-changes')).toBeHidden({ timeout });
});

test('SE12 Júlia cria e aprova diretamente', async ({ page }) => {
  await openSocial(page, 'ceo2'); const postId = await createPost(page); await card(page).click(); await sm(page, 'sm-caption').fill('Legenda pronta'); await sm(page, 'sm-save').click(); await card(page).click(); await sm(page, 'sm-approve').click();
  await expect(sm(page, 'sm-col-approved').getByTestId('sm-card').filter({ hasText: title })).toBeVisible({ timeout }); await waitReview(postId, r => r?.status === 'approved' && r.decidedBy === 'Julia');
});

test('SE13 calendário mostra post e abre ficha em dia vazio', async ({ page }) => {
  await seedPost(); await openSocial(page); await sm(page, 'sm-tab-calendar').click();
  const findDay = (date: string) => sm(page, 'sm-cal-day').filter({ visible: true }).and(page.locator(`[data-date="${date}"]`));
  // A data D+10 pode cair no mês seguinte.
  if (localDate(10).slice(0, 7) !== localDate().slice(0, 7)) await sm(page, 'sm-cal-next').click();
  await expect(findDay(localDate(10)).getByTestId('sm-cal-post').filter({ hasText: title })).toBeVisible({ timeout });
  const empty = localDate(11); if (empty.slice(0, 7) !== localDate(10).slice(0, 7)) await sm(page, 'sm-cal-next').click();
  await findDay(empty).click(); await expect(sm(page, 'sm-publish-date')).toHaveValue(empty, { timeout });
});

test('SE14 texto literal e link inseguro recusado', async ({ page }) => {
  await openSocial(page); const payload = '<img src=x onerror="window.__xss=1">';
  await sm(page, 'sm-new').click(); await sm(page, 'sm-title').fill(payload); await sm(page, 'sm-brand').selectOption('vra'); await sm(page, 'sm-publish-date').fill(localDate(10)); await sm(page, 'sm-caption').fill(payload); await sm(page, 'sm-file-url').fill('javascript:alert(1)'); await sm(page, 'sm-save').click();
  await expect(sm(page, 'sm-error')).toHaveText('O link do arquivo precisa começar com http:// ou https://.', { timeout }); await sm(page, 'sm-file-url').fill(''); await sm(page, 'sm-save').click();
  await expect(card(page, payload)).toContainText(payload, { timeout }); await card(page, payload).click(); await expect(sm(page, 'sm-caption')).toHaveValue(payload, { timeout }); expect(await page.evaluate(() => (window as Window & { __xss?: number }).__xss)).toBeUndefined();
});

test('SE15 post não aprovado não vai para Agendado', async ({ page }) => {
  await seedPost(); await page.setViewportSize({ width: 1920, height: 1080 }); await openSocial(page); const before = await readSocial<Post>('fluxo_sm_posts', id);
  await drag(page, card(page), sm(page, 'sm-col-scheduled'), async () => (await page.getByText('Esse post ainda não foi aprovado.').count()) > 0);
  await expect(page.getByText('Esse post ainda não foi aprovado.')).toBeVisible({ timeout }); expect(await readSocial<Post>('fluxo_sm_posts', id)).toEqual(before); expect(await readSocial<Review>('fluxo_sm_reviews', id)).toBeNull();
});
