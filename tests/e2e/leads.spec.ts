import { expect, test, type Page } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { AUTH_TIMEOUT, loginAs, submitLogin } from './support/app.ts';
import { resetEmulators, seedAll, seedLead, readStoredDoc, seedStoredDoc } from './support/emulator.ts';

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

test('LE09 envio manual sem dados pessoais, duplicação e exclusão', async ({page}) => {
  const privateContact = {name:'NomeSigilosoLE09', email:'sigilo-le09@example.test', phoneRaw:'11987654321', phoneE164:'5511987654321'};
  await seedLead('brf_envio', { contact:privateContact, revenueRange:'FaixaSigilosaLE09' });
  const leadUrl = 'http://127.0.0.1:8080/v1/projects/demo-fluxo/databases/(default)/documents/fluxo_leads/brf_envio';
  const readLead = async () => (await fetch(leadUrl, {headers:{Authorization:'Bearer owner'}})).json();
  const before = await readLead();
  await loginAs(page, userByKey('ceo')); await open(page);
  await page.getByTestId('lead-row').click();
  await page.getByTestId('lead-send-detail').click();
  const modal = page.getByTestId('cm-modal');
  await expect(modal).toBeVisible();
  for (const field of ['cm-company','cm-contact-name','cm-contact-info','cm-next-step','cm-notes']) await expect(page.getByTestId(field)).toHaveValue('');
  await expect(page.getByTestId('cm-stage')).toHaveValue('lead');
  await expect(page.getByTestId('cm-source')).toHaveValue('meta_ads');
  await expect(page.getByTestId('cm-owner')).toHaveValue('Bruno');
  for (const text of [...Object.values(privateContact), 'FaixaSigilosaLE09']) await expect(modal).not.toContainText(text);
  await page.getByTestId('cm-save').click();
  await expect(page.getByTestId('cm-error')).toHaveText('Informe o nome da empresa.');
  expect(await readStoredDoc('fluxo_deals/ld_brf_envio')).toBeNull();
  await page.getByTestId('cm-company').fill('Empresa LE09');
  await page.getByTestId('cm-save').click();
  await expect(modal).toBeHidden();
  const stored = await readStoredDoc('fluxo_deals/ld_brf_envio');
  expect(stored).not.toBeNull();
  const deal = JSON.parse(stored!.data);
  expect(deal).toMatchObject({ id:'ld_brf_envio', leadId:'brf_envio', source:'meta_ads', stage:'lead' });
  expect(await readLead()).toEqual(before);
  for (const text of Object.values(privateContact)) expect(stored!.data).not.toContain(text);
  await expect(page.getByTestId('lead-send')).toBeDisabled();
  await expect(page.getByTestId('lead-send')).toHaveText('Já no Kanban');
  await expect(page.getByTestId('lead-in-kanban')).toBeVisible();
  await page.getByTestId('nav-comercial').click();
  const card = page.getByTestId('cm-col-lead').getByTestId('cm-card').filter({hasText:'Empresa LE09'});
  await expect(card).toBeVisible(); await card.click();
  page.once('dialog', dialog => void dialog.accept());
  await page.getByTestId('cm-delete').click();
  await open(page); await expect(page.getByTestId('lead-send')).toBeEnabled();
});

test('LE10 equipe preserva vínculo e leitor aceita cartão antigo', async ({page}) => {
  await seedStoredDoc('fluxo_deals/ld_brf_1', {id:'ld_brf_1', company:'Vinculado LE10', stage:'lead', leadId:'brf_1', source:'meta_ads'});
  await seedStoredDoc('fluxo_deals/antigo', {id:'antigo', company:'Antigo LE10', stage:'lead', source:'desconhecida', leadId:'inválido'});
  await seedStoredDoc('fluxo_deals/semvinculo', {id:'semvinculo', company:'Sem vínculo LE10', stage:'lead'});
  await loginAs(page, userByKey('staff'));
  await expect(page.getByTestId('nav-leads')).toBeHidden();
  await page.getByTestId('nav-comercial').click();
  await page.getByTestId('cm-card').filter({hasText:'Vinculado LE10'}).click();
  await page.getByTestId('cm-company').fill('Editado LE10'); await page.getByTestId('cm-save').click();
  await expect.poll(async () => JSON.parse((await readStoredDoc('fluxo_deals/ld_brf_1'))!.data).leadId).toBe('brf_1');
  await page.getByTestId('cm-card').filter({hasText:'Antigo LE10'}).click();
  await expect(page.getByTestId('cm-source')).toHaveValue(''); await page.getByTestId('cm-save').click();
  await expect.poll(async () => JSON.parse((await readStoredDoc('fluxo_deals/antigo'))!.data).leadId).toBeNull();
  await page.getByTestId('cm-card').filter({hasText:'Sem vínculo LE10'}).click();
  await expect(page.getByTestId('cm-modal')).toBeVisible();
});

test('LE11 limite do vínculo aceita 57 caracteres e descarta 58', async ({page}) => {
  const valid = 'brf_' + 'a'.repeat(57);
  const invalid = 'brf_' + 'b'.repeat(58);
  await seedLead(valid);
  await loginAs(page, userByKey('ceo')); await open(page);
  const result = await page.evaluate(({valid, invalid}) => {
    const reader = (window as any).cmReadDeal;
    return [reader({id:'x', company:'X', stage:'lead', leadId:valid}).leadId,
      reader({id:'x', company:'X', stage:'lead', leadId:invalid}).leadId];
  }, {valid, invalid});
  expect(result).toEqual([valid, null]);
  await page.getByTestId('lead-send').click();
  await page.getByTestId('cm-company').fill('Empresa limite');
  await page.getByTestId('cm-save').click();
  await expect(page.getByTestId('cm-modal')).toBeHidden();
  const saved = await readStoredDoc('fluxo_deals/ld_' + valid);
  expect(JSON.parse(saved!.data).leadId).toBe(valid);
});
test('LE12 CEO exclui lead só depois de confirmar', async ({page}) => {
  await seedLead('brf_1', {contact:contact('Apagar')}); await seedLead('brf_2', {contact:contact('Ficar')});
  await loginAs(page, userByKey('ceo')); await open(page);
  await page.getByTestId('lead-row').filter({hasText:'Apagar'}).click();
  page.once('dialog', d => void d.dismiss());
  await page.getByTestId('lead-delete').click();
  await expect(page.locator('#leadModal')).toBeVisible();
  await expect(page.getByTestId('lead-row')).toHaveCount(2);
  let message = '';
  page.once('dialog', d => { message = d.message(); void d.accept(); });
  await page.getByTestId('lead-delete').click();
  await expect(page.locator('#leadModal')).toBeHidden();
  await expect(page.getByTestId('lead-row')).toHaveCount(1);
  await expect(page.getByTestId('lead-row')).toContainText('Ficar');
  expect(message).toBe('Excluir este lead? Não dá para desfazer.');
  await page.reload(); await open(page);
  await expect(page.getByTestId('lead-row')).toHaveCount(1);
});
