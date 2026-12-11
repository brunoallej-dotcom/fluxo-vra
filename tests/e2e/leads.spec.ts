import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, submitLogin } from './support/app.ts';
import { resetEmulators, seedAll, seedLead } from './support/emulator.ts';

const contact = (name: string, phone: string | null = null) => ({name, email:null, phoneRaw:'', phoneE164:phone});
const open = async (page: Page) => { await page.getByTestId('nav-leads').click(); };
test.use({ timezoneId: 'America/Sao_Paulo', actionTimeout: AUTH_TIMEOUT });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); });

test('LE01 staff não vê Leads nem abre link direto', async ({page}) => {
  await seedLead('brf_1');
  await page.goto('/?emulator=1&lead=brf_1');
  await page.waitForFunction(() => Boolean((window as any)._fbReady));
  await page.evaluate(() => {
    const w = window as any; w.__leadCollections = 0;
    const original = w._fb.collection;
    w._fb.collection = (...args: unknown[]) => { if (args[1] === 'fluxo_leads') w.__leadCollections++; return original(...args); };
  });
  await submitLogin(page, userByKey('staff').email, userByKey('staff').password);
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('nav-leads')).toBeHidden();
  await expect(page.locator('#leadModal')).toBeHidden();
  expect(await page.evaluate(() => (window as any).__leadCollections)).toBe(0);
});
test('LE02 ordem, filtro padrão e badge', async ({page}) => {
  await seedLead('brf_1', {contact:contact('Primeiro'), receivedAt:new Date('2026-12-10T12:00:00Z')});
  await seedLead('brf_2', {contact:contact('Segundo'), receivedAt:new Date('2026-12-10T13:00:00Z')});
  await seedLead('brf_3', {contact:contact('Outro'), assignedTo:'Julia', receivedAt:new Date('2026-12-10T14:00:00Z')});
  await loginAs(page, userByKey('ceo')); await open(page);
  await expect(page.getByTestId('lead-row')).toHaveCount(2);
  await expect(page.getByTestId('lead-row').first()).toContainText('Segundo');
  await expect(page.getByTestId('leads-mine')).toHaveAttribute('aria-pressed','true');
  await expect(page.getByTestId('nav-leads-badge')).toHaveText('2');
  await page.getByTestId('leads-all').click();
  await expect(page.getByTestId('lead-row')).toHaveCount(3);
  await expect(page.getByTestId('lead-row').first()).toContainText('Outro');
});
test('LE03 edita e persiste status, responsável e nota; edição só da nota funciona', async ({page}) => {
  await seedLead('brf_1'); await loginAs(page, userByKey('ceo')); await open(page);
  await page.getByTestId('lead-row').first().click();
  await page.locator('#leadStatus').selectOption('contacted');
  await page.locator('#leadAssignee').selectOption('Julia');
  await page.locator('#leadNote').fill('Primeira nota'); await page.locator('#leadSave').click();
  await expect(page.locator('#leadModal')).toBeHidden();
  await page.reload(); await open(page); await page.getByTestId('leads-all').click();
  await page.getByTestId('lead-row').first().click();
  await expect(page.locator('#leadStatus')).toHaveValue('contacted');
  await expect(page.locator('#leadAssignee')).toHaveValue('Julia');
  await expect(page.locator('#leadNote')).toHaveValue('Primeira nota');
  await page.locator('#leadNote').fill('Só nota'); await page.locator('#leadSave').click();
  await expect(page.locator('#leadModal')).toBeHidden();
  await page.reload(); await open(page); await page.getByTestId('leads-all').click();
  await page.getByTestId('lead-row').first().click();
  await expect(page.locator('#leadNote')).toHaveValue('Só nota');
  await expect(page.locator('#leadStatus')).toHaveValue('contacted');
  await expect(page.locator('#leadAssignee')).toHaveValue('Julia');
});
test('LE04 textos maliciosos e id inválido não executam', async ({page}) => {
  let dialogs = 0; page.on('dialog', d => { dialogs++; void d.dismiss(); });
  const payload = '<img src=x onerror="window.__xss=1">', bad = "'-alert(1)-'";
  await seedLead('brf_1', {contact:contact(payload), statusNote:bad, revenueRange:payload, answers:[{q:payload,a:bad}], attribution:{utmSource:payload}});
  await seedLead('1);window.__xss=1;(', {contact:contact('Inválido')});
  await loginAs(page, userByKey('ceo')); await open(page);
  await expect(page.getByTestId('lead-row')).toHaveCount(1);
  await page.getByTestId('lead-row').first().click();
  await expect(page.locator('#leadTitle')).toHaveText(payload);
  await expect(page.locator('#leadNote')).toHaveValue(bad);
  expect(await page.evaluate(() => (window as unknown as {__xss?:number}).__xss)).toBeUndefined();
  expect(dialogs).toBe(0);
});
test('LE05 link direto abre modal depois do login', async ({page}) => {
  await seedLead('brf_1'); await page.goto('/?emulator=1&lead=brf_1');
  await submitLogin(page, userByKey('ceo').email, userByKey('ceo').password);
  await expect(page.locator('#leadModal')).toBeVisible();
});
test('LE06 aviso não saiu aparece', async ({page}) => {
  await seedLead('brf_1', {notify:{status:'failed'}}); await loginAs(page, userByKey('ceo')); await open(page);
  await expect(page.getByTestId('lead-notify-warning')).toContainText('aviso não saiu');
});
test('LE07 telefone repetido marca ambos', async ({page}) => {
  await seedLead('brf_1', {contact:contact('Um','5511999999999')});
  await seedLead('brf_2', {contact:contact('Dois','5511999999999')});
  await loginAs(page, userByKey('ceo')); await open(page);
  await expect(page.getByTestId('lead-dup')).toHaveCount(2);
});
test('LE08 id inválido descartado e aviso exibido', async ({page}) => {
  await seedLead('invalido', {contact:contact('Não aparece')});
  await loginAs(page, userByKey('ceo')); await open(page);
  await expect(page.getByTestId('lead-row')).toHaveCount(0);
  await expect(page.locator('.toast').filter({hasText:'leads'})).toBeVisible();
});
