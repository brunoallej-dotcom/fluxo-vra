import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, limitToLast, orderBy, query, serverTimestamp, setDoc, setLogLevel, updateDoc, where } from 'firebase/firestore';
import { loadUsers, userByKey, type FixtureKey } from '../fixtures/users.ts';

setLogLevel('silent');
async function assertDenied(operation: Promise<unknown>): Promise<void> {
  let passed = false;
  let error: unknown;
  try { await operation; passed = true; } catch (e) { error = e; }
  if (passed) throw new Error('esperava permission-denied, mas a operação foi permitida');
  const code = String((error as { code?: unknown } | null)?.code ?? '').toLowerCase().replace(/_/g, '-').replace(/^firestore\//, '');
  if (code !== 'permission-denied') throw new Error(`esperava permission-denied, mas veio outro erro (code="${code}"): ${String(error)}`);
}
let env: RulesTestEnvironment;
const path = 'fluxo_leads/brf_1';
const stamp = Timestamp.fromDate(new Date('2026-01-01T00:00:00Z'));
const lead = {
  schemaVersion: 1, source: 'brforms', formId: '1', formTitle: 'Form', submissionId: '1',
  submittedAt: stamp, submittedAtRaw: '', receivedAt: stamp, events: [], formQualified: true,
  contact: { name: 'Teste', email: null, phoneRaw: '', phoneE164: null }, revenueRange: null,
  answers: [], mappingOk: true, attribution: {}, assignedTo: null, status: 'new', statusNote: '',
  statusUpdatedBy: null, statusUpdatedAt: null, notify: { status: 'pending' }, retainUntil: stamp,
};
const dbOf = (key: FixtureKey) => env.authenticatedContext(userByKey(key).uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const valid = () => ({ status: 'contacted', statusNote: 'Nota', assignedTo: 'Bruno', statusUpdatedBy: userByKey('ceo').uid, statusUpdatedAt: serverTimestamp() });
beforeAll(async () => { env = await initializeTestEnvironment({ projectId: 'demo-fluxo', firestore: { rules: readFileSync('firestore.rules', 'utf8') } }); });
afterAll(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const user of loadUsers()) if (user.profile) await setDoc(doc(db, `fluxo_users/${user.uid}`), user.profile);
    await setDoc(doc(db, `fluxo_users/${userByKey('inactive').uid}`), { ...userByKey('inactive').profile!, role: 'ceo', active: false });
    await setDoc(doc(db, path), lead);
    await setDoc(doc(db, 'fluxo_lead_tracking/x'), { fbclid: 'x' });
    await setDoc(doc(db, 'fluxo_lead_meta/rotation'), { qualifiedNext: 0 });
    await setDoc(doc(db, `${path}/x/y`), { value: 1 });
  });
});
describe('Leads — regras LR01–LR15', () => {
  it('LR01 anônimo não lê nem lista', async () => {
    await assertDenied(getDoc(doc(anon(), path)));
    await assertDenied(getDocs(query(collection(anon(), 'fluxo_leads'), limit(200))));
  });
  it('LR02 staff não lê, lista ou atualiza', async () => {
    const db = dbOf('staff');
    await assertDenied(getDoc(doc(db, path)));
    await assertDenied(getDocs(query(collection(db, 'fluxo_leads'), limit(200))));
    await assertDenied(updateDoc(doc(db, path), { ...valid(), statusUpdatedBy: userByKey('staff').uid }));
  });
  it('LR03 CEO inativo e sem perfil são negados', async () => {
    for (const key of ['inactive', 'noprofile'] as const) {
      const db = dbOf(key);
      await assertDenied(getDoc(doc(db, path)));
      await assertDenied(getDocs(query(collection(db, 'fluxo_leads'), limit(200))));
      await assertDenied(updateDoc(doc(db, path), { ...valid(), statusUpdatedBy: userByKey(key).uid }));
      await assertDenied(deleteDoc(doc(db, path)));
    }
  });
  it('LR04 CEO lê e lista com limite 200', async () => {
    for (const key of ['ceo', 'ceo2'] as const) {
      const db = dbOf(key);
      await assertSucceeds(getDoc(doc(db, path)));
      await assertSucceeds(getDocs(query(collection(db, 'fluxo_leads'), limit(200))));
      await assertSucceeds(getDocs(query(collection(db, 'fluxo_leads'), orderBy('receivedAt', 'desc'), limit(100))));
    }
  });
  it('LR05 CEO não lista sem limite ou acima de 200', async () => {
    const db = dbOf('ceo');
    await assertDenied(getDocs(collection(db, 'fluxo_leads')));
    await assertDenied(getDocs(query(collection(db, 'fluxo_leads'), limit(201))));
    await assertDenied(getDocs(query(collection(db, 'fluxo_leads'), orderBy('receivedAt', 'desc'), limitToLast(201))));
    await assertDenied(getDocs(query(collection(db, 'fluxo_leads'), where('status', '==', 'new'))));
  });
  it('LR06 ninguém cria pelo cliente', async () => {
    for (const db of [anon(), dbOf('ceo'), dbOf('staff'), dbOf('inactive'), dbOf('noprofile')])
      await assertDenied(setDoc(doc(db, 'fluxo_leads/brf_2'), lead));
  });
  it('LR07 CEO atualiza campos permitidos com autoria', async () => {
    await assertSucceeds(updateDoc(doc(dbOf('ceo'), path), valid()));
  });
  it('LR08 campos protegidos e chave nova não podem mudar', async () => {
    const ref = doc(dbOf('ceo'), path);
    for (const change of [{ contact: {} }, { attribution: { utmSource: 'x' } }, { notify: {} }, { receivedAt: Timestamp.fromMillis(1) }, { retainUntil: Timestamp.fromMillis(1) }, { extra: true }])
      await assertDenied(updateDoc(ref, { ...valid(), ...change }));
  });
  it('LR08b campos protegidos aninhados, removidos ou com tipo nulo são negados', async () => {
    const ref = doc(dbOf('ceo'), path);
    for (const change of [{ 'contact.name': 'x' }, { 'attribution.utmSource': 'x' }, { source: deleteField() }, { notify: deleteField() }, { retainUntil: 'x' }, { status: null }, { statusNote: null }, { statusUpdatedBy: null }, { statusUpdatedAt: null }])
      await assertDenied(updateDoc(ref, { ...valid(), ...change }));
  });
  it('LR09a substituição omitindo campo protegido é negada', async () => {
    const { contact: _contact, ...withoutContact } = lead;
    await assertDenied(setDoc(doc(dbOf('ceo'), path), { ...withoutContact, ...valid() }));
  });
  it('LR09b substituição alterando campo protegido é negada', async () => {
    await assertDenied(setDoc(doc(dbOf('ceo'), path), { ...lead, ...valid(), notify: { status: 'changed' } }));
  });
  it('LR09c substituição que preserva campos protegidos é permitida', async () => {
    await assertSucceeds(setDoc(doc(dbOf('ceo'), path), { ...lead, ...valid() }));
  });
  it('LR10 status inválido ou ausente é negado', async () => {
    const ref = doc(dbOf('ceo'), path);
    for (const status of ['unknown', 1, deleteField()]) await assertDenied(updateDoc(ref, { ...valid(), status }));
  });
  it('LR11 autoria de outro uid e horário não servidor são negados', async () => {
    const ref = doc(dbOf('ceo'), path);
    await assertDenied(updateDoc(ref, { ...valid(), statusUpdatedBy: userByKey('ceo2').uid }));
    await assertDenied(updateDoc(ref, { ...valid(), statusUpdatedAt: stamp }));
  });
  it('LR12 valores de nota, responsável e status válidos são permitidos', async () => {
    const ref = doc(dbOf('ceo'), path);
    await assertSucceeds(updateDoc(ref, { ...valid(), assignedTo: null }));
    await assertSucceeds(updateDoc(ref, { ...valid(), statusNote: 'x'.repeat(1000) }));
    await assertSucceeds(updateDoc(ref, { ...valid(), assignedTo: 'A' + 'a_'.repeat(15) + 'a' }));
    for (const status of ['new', 'contacted', 'qualified', 'disqualified', 'converted', 'spam'])
      await assertSucceeds(updateDoc(ref, { ...valid(), status }));
  });
  it('LR12b nota, responsável e status inválidos são negados', async () => {
    const ref = doc(dbOf('ceo'), path);
    for (const statusNote of ['x'.repeat(1001), 1]) await assertDenied(updateDoc(ref, { ...valid(), statusNote }));
    for (const assignedTo of ['a b', '<x>', 1, 'A' + 'a_'.repeat(15) + 'aa']) await assertDenied(updateDoc(ref, { ...valid(), assignedTo }));
    await assertDenied(updateDoc(ref, { ...valid(), status: 'invalid' }));
  });
  it('LR13 CEO exclui e staff ou anônimo não excluem', async () => {
    await assertDenied(deleteDoc(doc(anon(), path)));
    await assertDenied(deleteDoc(doc(dbOf('staff'), path)));
    await assertSucceeds(deleteDoc(doc(dbOf('ceo'), path)));
  });
  it('LR14 tracking e meta são inacessíveis ao CEO', async () => {
    const db = dbOf('ceo');
    for (const p of ['fluxo_lead_tracking/x', 'fluxo_lead_meta/rotation']) {
      await assertDenied(getDoc(doc(db, p)));
      await assertDenied(getDocs(collection(db, p.split('/')[0]!)));
      await assertDenied(setDoc(doc(db, p), { value: 1 }));
      await assertDenied(deleteDoc(doc(db, p)));
    }
  });
  it('LR15 subcoleção é inacessível', async () => {
    const ref = doc(dbOf('ceo'), `${path}/x/y`);
    await assertDenied(getDoc(ref));
    await assertDenied(setDoc(ref, { value: 2 }));
    await assertDenied(deleteDoc(ref));
  });
});
