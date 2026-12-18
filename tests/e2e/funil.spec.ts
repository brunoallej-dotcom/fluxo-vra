import { expect, test } from '@playwright/test';
import { userByKey } from '../fixtures/users.ts';
import { loginAs } from './support/app.ts';
import { resetEmulators, seedAll, seedLead, seedStoredDoc } from './support/emulator.ts';

test.use({ timezoneId:'America/Sao_Paulo' });
test.beforeEach(async () => { await resetEmulators(); await seedAll(); });

test('funil mensal mostra números da empresa e reage a alterações', async ({ page }) => {
  const now = new Date();
  const month = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Sao_Paulo', year:'numeric', month:'2-digit'}).format(now);
  const current = new Date(`${month}-15T15:00:00Z`);
  const previous = new Date(current); previous.setUTCMonth(previous.getUTCMonth() - 1);
  const oldMonth = previous.toISOString().slice(0, 7);
  await seedLead('brf_atual', {receivedAt:current, formQualified:true});
  await seedLead('brf_atual2', {receivedAt:current, assignedTo:'Julia'});
  await seedLead('brf_antigo', {receivedAt:previous, formQualified:true});
  await seedStoredDoc('fluxo_deals/proposta', {id:'proposta', company:'Empresa', stage:'proposal', value:1200});
  await seedStoredDoc('fluxo_deals/ganho', {id:'ganho', company:'Outra', stage:'won', value:2500, closedAt:`${month}-10`});
  await seedStoredDoc('fluxo_deals/antigo', {id:'antigo', company:'Antiga', stage:'won', value:9000, closedAt:`${oldMonth}-10`});
  await loginAs(page, userByKey('ceo'));
  await page.getByTestId('nav-ceo').first().click();
  await expect(page.getByTestId('funnel-leads')).toHaveText('2');
  await expect(page.getByTestId('funnel-qualified')).toHaveText('1');
  await expect(page.getByTestId('funnel-proposal')).toContainText('1');
  await expect(page.getByTestId('funnel-proposal')).toContainText('1.200');
  await expect(page.getByTestId('funnel-won')).toContainText('2.500');
  await expect(page.getByTestId('funnel-won')).toContainText('1');
  await page.locator('#ceo-btn-Julia').click();
  await expect(page.getByTestId('funnel-leads')).toHaveText('2');
  await seedLead('brf_novo', {receivedAt:current});
  await expect(page.getByTestId('funnel-leads')).toHaveText('3');
  await seedStoredDoc('fluxo_deals/mais', {id:'mais', company:'Mais', stage:'proposal', value:300});
  await expect(page.getByTestId('funnel-proposal')).toContainText('1.500');
});


test("marca as contagens como parciais quando há 100 leads no mês", async ({page}) => {
  const month = new Intl.DateTimeFormat("en-CA", {timeZone:"America/Sao_Paulo", year:"numeric", month:"2-digit"}).format(new Date());
  const receivedAt = new Date(`${month}-15T15:00:00Z`);
  await Promise.all(Array.from({length:100}, (_, index) => seedLead(`brf_funil_${String(index + 1).padStart(3, "0")}`, {receivedAt, formQualified:index < 40})));
  await loginAs(page, userByKey("ceo"));
  await page.getByTestId("nav-ceo").first().click();
  await expect(page.getByTestId("funnel-leads")).toHaveText("100+");
  await expect(page.getByTestId("funnel-qualified")).toHaveText("40+");
});

test('equipe não vê o funil', async ({page}) => {
  await loginAs(page, userByKey('staff'));
  await expect(page.getByTestId('ceo-funnel')).toHaveCount(0);
  await expect(page.getByTestId('nav-ceo')).toBeHidden();
});
