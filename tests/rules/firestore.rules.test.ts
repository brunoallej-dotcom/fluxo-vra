// Testes das regras COMPLETAS do Firestore — docs/specs/autenticacao-multiusuario.md §5.2 e §7.1 (R01–R13).
// Substituem os testes de contenção (C01–C11), que saíram junto com as regras de contenção (Onda 2).
// Os casos X01… são bordas extras além da tabela da spec; R01–R13 seguem exatamente a tabela.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Timestamp,
  collection,
  deleteDoc,
  deleteField,
  documentId,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
} from 'firebase/firestore';
import { loadUsers, userByKey, type FixtureKey } from '../fixtures/users.ts';

// As recusas esperadas (assertDenied) geram logs de PERMISSION_DENIED no SDK; silencia para a saída listar só os casos.
setLogLevel('silent');

// Negação estrita: só conta se a operação for rejeitada com o código permission-denied do Firestore.
// Qualquer outro erro (formato, rede, argumento inválido) faz o teste falhar em vez de passar como "a regra negou".
// (O assertFails da biblioteca também aceita por trecho da mensagem; aqui olhamos só o `code`.)
async function assertDenied(operation: Promise<unknown>): Promise<void> {
  let passed = false;
  let error: unknown;
  try {
    await operation;
    passed = true;
  } catch (e) {
    error = e;
  }
  if (passed) throw new Error('esperava permission-denied, mas a operação foi permitida');
  const code = String((error as { code?: unknown } | null)?.code ?? '')
    .toLowerCase()
    .replace(/_/g, '-')
    .replace(/^firestore\//, '');
  if (code !== 'permission-denied') {
    throw new Error(`esperava permission-denied, mas veio outro erro (code="${code}"): ${String(error)}`);
  }
}

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-fluxo',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

// Perfis "quebrados" (só para as bordas): o app nunca os cria, mas a regra precisa falhar fechada.
const BROKEN_NO_ACTIVE = 'uid-perfil-sem-active';
const BROKEN_ACTIVE_STRING = 'uid-perfil-active-texto';

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    // Perfis a partir da fixture (a conta `noprofile` fica sem documento de propósito).
    for (const user of loadUsers()) {
      if (user.profile) await setDoc(doc(db, `fluxo_users/${user.uid}`), user.profile);
    }
    const { active: _active, ...withoutActive } = userByKey('staff').profile!;
    await setDoc(doc(db, `fluxo_users/${BROKEN_NO_ACTIVE}`), withoutActive);
    await setDoc(doc(db, `fluxo_users/${BROKEN_ACTIVE_STRING}`), { ...userByKey('staff').profile!, active: 'true' });
    // Dados.
    await setDoc(doc(db, 'fluxo/tasks'), { data: '[]' });
    await setDoc(doc(db, 'fluxo/meetings'), { data: '[]' });
    await setDoc(doc(db, 'fluxo/routine'), { data: '[[],[],[],[],[],[],[]]' });
    await setDoc(doc(db, 'fluxo/routine_Vinicius'), { data: '[[],[],[],[],[],[],[]]' });
    await setDoc(doc(db, 'fluxo/routine_Luiza'), { data: '[[],[],[],[],[],[],[]]' }); // pessoa sem conta de teste
    await setDoc(doc(db, 'fluxo/routine_Inativo'), { data: '[[],[],[],[],[],[],[]]' });
    await setDoc(doc(db, 'fluxo/settings'), { data: '{}' });
    await setDoc(doc(db, 'fluxo_clients/1'), { data: '{}' });
    await setDoc(doc(db, 'fluxo_clients/2'), { data: '{}' });
    await setDoc(doc(db, 'hack/x'), { a: 1 });
  });
});

const anonDb = () => env.unauthenticatedContext().firestore();
const dbOf = (key: FixtureKey) => env.authenticatedContext(userByKey(key).uid).firestore();
const dbOfUid = (uid: string) => env.authenticatedContext(uid).firestore();

// Payload válido (§5.2): { data, updatedBy: uid de quem grava, updatedAt: serverTimestamp() }.
const validFor = (uid: string, data = '[]') => ({ data, updatedBy: uid, updatedAt: serverTimestamp() });
const valid = (key: FixtureKey, data = '[]') => validFor(userByKey(key).uid, data);

const EMPTY_ROUTINE = '[[],[],[],[],[],[],[]]';

describe('regras completas — tabela R01–R13 (spec §7.1)', () => {
  it('R01 anônimo lê fluxo/tasks → nega', async () => {
    await assertDenied(getDoc(doc(anonDb(), 'fluxo/tasks')));
  });

  it('R02 logado sem perfil lê fluxo/tasks → nega', async () => {
    await assertDenied(getDoc(doc(dbOf('noprofile'), 'fluxo/tasks')));
  });

  it('R03 logado com active:false lê fluxo/tasks → nega', async () => {
    await assertDenied(getDoc(doc(dbOf('inactive'), 'fluxo/tasks')));
  });

  it('R04 membro ativo lê fluxo/tasks, fluxo/meetings e fluxo_clients/* → permite', async () => {
    for (const key of ['ceo', 'ceo2', 'staff'] as const) {
      const db = dbOf(key);
      await assertSucceeds(getDoc(doc(db, 'fluxo/tasks')));
      await assertSucceeds(getDoc(doc(db, 'fluxo/meetings')));
      await assertSucceeds(getDoc(doc(db, 'fluxo_clients/1')));
      await assertSucceeds(getDocs(collection(db, 'fluxo_clients'))); // o app assina a coleção inteira
    }
  });

  it('R05 membro grava fluxo/tasks com payload válido → permite', async () => {
    await assertSucceeds(setDoc(doc(dbOf('ceo'), 'fluxo/tasks'), valid('ceo', '[{"id":1}]')));
    await assertSucceeds(setDoc(doc(dbOf('staff'), 'fluxo/tasks'), valid('staff', '[{"id":2}]')));
  });

  it('R06 grava sem updatedBy, com updatedBy de outro uid ou com updatedAt ≠ request.time → nega', async () => {
    const ceo = userByKey('ceo');
    const other = userByKey('ceo2');
    const db = dbOf('ceo');
    const tasks = doc(db, 'fluxo/tasks');
    // sem updatedBy
    await assertDenied(setDoc(tasks, { data: '[]', updatedAt: serverTimestamp() }));
    // updatedBy de outro uid (inclusive outro membro ativo)
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: other.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo/tasks'), { data: '[]', updatedBy: ceo.uid, updatedAt: serverTimestamp() }));
    // updatedAt diferente de request.time (relógio do cliente no passado e no futuro)
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: ceo.uid, updatedAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) }));
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: ceo.uid, updatedAt: Timestamp.fromDate(new Date('2099-01-01T00:00:00Z')) }));
    // controle: com serverTimestamp() e o próprio uid, a mesma gravação passa
    await assertSucceeds(setDoc(tasks, validFor(ceo.uid)));
  });

  it('R07 grava com chave extra ou data acima de 900 000 caracteres → nega', async () => {
    const tasks = doc(dbOf('ceo'), 'fluxo/tasks');
    await assertDenied(setDoc(tasks, { ...valid('ceo'), extra: true }));
    await assertDenied(setDoc(tasks, valid('ceo', 'x'.repeat(900_001))));
  });

  it('R08 membro apaga fluxo/tasks → nega', async () => {
    await assertDenied(deleteDoc(doc(dbOf('ceo'), 'fluxo/tasks')));
    await assertDenied(deleteDoc(doc(dbOf('staff'), 'fluxo/tasks')));
  });

  it('R09 membro lê e grava a rotina do próprio routineId → permite', async () => {
    // Bruno e Júlia compartilham `routine` (Q6); Vinicius tem a dele.
    for (const key of ['ceo', 'ceo2'] as const) {
      await assertSucceeds(getDoc(doc(dbOf(key), 'fluxo/routine')));
      await assertSucceeds(setDoc(doc(dbOf(key), 'fluxo/routine'), valid(key, EMPTY_ROUTINE)));
    }
    await assertSucceeds(getDoc(doc(dbOf('staff'), 'fluxo/routine_Vinicius')));
    await assertSucceeds(setDoc(doc(dbOf('staff'), 'fluxo/routine_Vinicius'), valid('staff', EMPTY_ROUTINE)));
  });

  it('R10 membro lê e grava a rotina de outro routineId → nega', async () => {
    // CEO na rotina da equipe e equipe na rotina dos CEOs, sempre com payload válido
    // (a recusa vem da posse da rotina, não do formato).
    await assertDenied(getDoc(doc(dbOf('ceo'), 'fluxo/routine_Vinicius')));
    await assertDenied(setDoc(doc(dbOf('ceo'), 'fluxo/routine_Vinicius'), valid('ceo', EMPTY_ROUTINE)));
    await assertDenied(getDoc(doc(dbOf('staff'), 'fluxo/routine')));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo/routine'), valid('staff', EMPTY_ROUTINE)));
    await assertDenied(getDoc(doc(dbOf('staff'), 'fluxo/routine_Luiza')));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo/routine_Luiza'), valid('staff', EMPTY_ROUTINE)));
  });

  it('R11 qualquer cliente grava em fluxo_users/* (inclusive o próprio) → nega', async () => {
    const ceo = userByKey('ceo');
    const staff = userByKey('staff');
    // o próprio perfil: alterar papel (escalada de privilégio), apagar
    await assertDenied(setDoc(doc(dbOf('staff'), `fluxo_users/${staff.uid}`), { ...staff.profile!, role: 'ceo' }));
    await assertDenied(updateDoc(doc(dbOf('staff'), `fluxo_users/${staff.uid}`), { role: 'ceo' }));
    await assertDenied(setDoc(doc(dbOf('ceo'), `fluxo_users/${ceo.uid}`), { ...ceo.profile!, title: 'Outro' }));
    await assertDenied(deleteDoc(doc(dbOf('ceo'), `fluxo_users/${ceo.uid}`)));
    // perfil de outra pessoa e criação de perfil novo
    await assertDenied(setDoc(doc(dbOf('ceo'), `fluxo_users/${staff.uid}`), { ...staff.profile!, active: false }));
    await assertDenied(setDoc(doc(dbOf('ceo'), 'fluxo_users/novo'), ceo.profile!));
    // sem perfil e anônimo não se auto-provisionam
    const noprofile = userByKey('noprofile');
    await assertDenied(setDoc(doc(dbOf('noprofile'), `fluxo_users/${noprofile.uid}`), ceo.profile!));
    await assertDenied(setDoc(doc(anonDb(), 'fluxo_users/novo'), ceo.profile!));
    // inativo não se reativa
    const inactive = userByKey('inactive');
    await assertDenied(updateDoc(doc(dbOf('inactive'), `fluxo_users/${inactive.uid}`), { active: true }));
  });

  it('R12 membro lê e grava coleção não listada → nega', async () => {
    const db = dbOf('ceo');
    await assertDenied(getDoc(doc(db, 'hack/x')));
    await assertDenied(getDocs(collection(db, 'hack')));
    await assertDenied(setDoc(doc(db, 'hack/y'), valid('ceo')));
    await assertDenied(setDoc(doc(db, 'hack/x'), { a: 2 }));
    await assertDenied(deleteDoc(doc(db, 'hack/x')));
    await assertDenied(setDoc(doc(db, 'fluxo_config/geral'), valid('ceo')));
  });

  it('R13 membro apaga fluxo_clients/{id} → permite (Q3: a equipe pode excluir clientes)', async () => {
    await assertSucceeds(deleteDoc(doc(dbOf('ceo'), 'fluxo_clients/1')));
    await assertSucceeds(deleteDoc(doc(dbOf('staff'), 'fluxo_clients/2')));
  });
});

describe('regras completas — casos extras de borda', () => {
  it('X01 inativo não lê nem grava nada, nem a própria rotina (acesso cortado na hora)', async () => {
    const db = dbOf('inactive');
    await assertDenied(getDoc(doc(db, 'fluxo/meetings')));
    await assertDenied(getDoc(doc(db, 'fluxo_clients/1')));
    await assertDenied(getDocs(collection(db, 'fluxo_clients')));
    await assertDenied(getDoc(doc(db, 'fluxo/routine_Inativo')));
    await assertDenied(setDoc(doc(db, 'fluxo/tasks'), valid('inactive')));
    await assertDenied(setDoc(doc(db, 'fluxo/routine_Inativo'), valid('inactive', EMPTY_ROUTINE)));
    await assertDenied(setDoc(doc(db, 'fluxo_clients/9'), valid('inactive')));
    await assertDenied(deleteDoc(doc(db, 'fluxo_clients/1')));
  });

  it('X02 logado sem perfil não grava (payload válido), não apaga e não lista fluxo_users', async () => {
    const db = dbOf('noprofile');
    await assertDenied(setDoc(doc(db, 'fluxo/tasks'), valid('noprofile')));
    await assertDenied(setDoc(doc(db, 'fluxo/routine'), valid('noprofile', EMPTY_ROUTINE)));
    await assertDenied(setDoc(doc(db, 'fluxo_clients/9'), valid('noprofile')));
    await assertDenied(deleteDoc(doc(db, 'fluxo_clients/1')));
    await assertDenied(getDocs(collection(db, 'fluxo_users')));
  });

  it('X03 fluxo_users: cada um lê o próprio perfil (RF-04); só membro ativo lê o de outro e lista (RF-06)', async () => {
    const ceo = userByKey('ceo');
    const inactive = userByKey('inactive');
    const noprofile = userByKey('noprofile');

    // Inativo lê o próprio perfil e o app vê active:false (RF-04); sem perfil lê o próprio e recebe "não existe".
    const inactiveSnap = await assertSucceeds(getDoc(doc(dbOf('inactive'), `fluxo_users/${inactive.uid}`)));
    expect(inactiveSnap.exists()).toBe(true);
    expect(inactiveSnap.data()?.active).toBe(false);
    const noprofileSnap = await assertSucceeds(getDoc(doc(dbOf('noprofile'), `fluxo_users/${noprofile.uid}`)));
    expect(noprofileSnap.exists()).toBe(false);

    // Inativo e sem perfil NÃO leem o perfil de outra pessoa nem listam a coleção.
    await assertDenied(getDoc(doc(dbOf('inactive'), `fluxo_users/${ceo.uid}`)));
    await assertDenied(getDoc(doc(dbOf('noprofile'), `fluxo_users/${ceo.uid}`)));
    await assertDenied(getDocs(collection(dbOf('inactive'), 'fluxo_users')));
    await assertDenied(getDocs(collection(dbOf('noprofile'), 'fluxo_users')));

    // Membro ativo lê o próprio, o de outro e lista todos.
    await assertSucceeds(getDoc(doc(dbOf('ceo'), `fluxo_users/${ceo.uid}`)));
    await assertSucceeds(getDoc(doc(dbOf('staff'), `fluxo_users/${ceo.uid}`)));
    await assertSucceeds(getDoc(doc(dbOf('ceo'), `fluxo_users/${inactive.uid}`)));
    const list = await assertSucceeds(getDocs(collection(dbOf('staff'), 'fluxo_users')));
    expect(list.size).toBeGreaterThanOrEqual(4);

    // Anônimo não lê nada.
    await assertDenied(getDoc(doc(anonDb(), `fluxo_users/${ceo.uid}`)));
    await assertDenied(getDocs(collection(anonDb(), 'fluxo_users')));
  });

  it('X04 anônimo não lista, não grava (nem com payload bem formado) e não apaga', async () => {
    const db = anonDb();
    await assertDenied(getDocs(collection(db, 'fluxo_clients')));
    await assertDenied(getDoc(doc(db, 'fluxo/meetings')));
    await assertDenied(getDoc(doc(db, 'fluxo/routine')));
    await assertDenied(setDoc(doc(db, 'fluxo/tasks'), { data: '[]' }));
    await assertDenied(setDoc(doc(db, 'fluxo/tasks'), { data: '[]', updatedBy: userByKey('ceo').uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(doc(db, 'fluxo_clients/9'), { data: '{}' }));
    await assertDenied(deleteDoc(doc(db, 'fluxo_clients/1')));
    await assertDenied(deleteDoc(doc(db, 'fluxo/tasks')));
  });

  it('X05 membro não apaga fluxo/meetings nem nenhuma rotina', async () => {
    await assertDenied(deleteDoc(doc(dbOf('ceo'), 'fluxo/meetings')));
    await assertDenied(deleteDoc(doc(dbOf('ceo'), 'fluxo/routine')));
    await assertDenied(deleteDoc(doc(dbOf('staff'), 'fluxo/routine_Vinicius')));
  });

  it('X06 payload: faltando campo, tipo errado e limite exato de 900 000 caracteres', async () => {
    const ceo = userByKey('ceo');
    const tasks = doc(dbOf('ceo'), 'fluxo/tasks');
    // faltando data ou updatedAt
    await assertDenied(setDoc(tasks, { updatedBy: ceo.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: ceo.uid }));
    await assertDenied(setDoc(tasks, { data: '[]' }));
    // tipos errados
    await assertDenied(setDoc(tasks, { data: 123, updatedBy: ceo.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(tasks, { data: [], updatedBy: ceo.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: 123, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(tasks, { data: '[]', updatedBy: ceo.uid, updatedAt: '2026-11-16' }));
    // outras chaves extras além da primeira
    await assertDenied(setDoc(tasks, { ...valid('ceo'), updatedByName: 'Bruno' }));
    // limite: 900 000 caracteres passa, 900 001 não (R07)
    await assertSucceeds(setDoc(tasks, valid('ceo', 'x'.repeat(900_000))));
    await assertDenied(setDoc(tasks, valid('ceo', 'x'.repeat(900_001))));
  });

  it('X07 payload inválido também é negado em meetings, rotina e fluxo_clients', async () => {
    const ceo = userByKey('ceo');
    const staff = userByKey('staff');
    await assertSucceeds(setDoc(doc(dbOf('ceo'), 'fluxo/meetings'), valid('ceo', '[]')));
    await assertDenied(setDoc(doc(dbOf('ceo'), 'fluxo/meetings'), { data: '[]' }));
    await assertDenied(setDoc(doc(dbOf('ceo'), 'fluxo/routine'), { data: EMPTY_ROUTINE, updatedBy: staff.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo/routine_Vinicius'), { ...valid('staff', EMPTY_ROUTINE), extra: 1 }));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo_clients/1'), { data: '{}', updatedBy: ceo.uid, updatedAt: serverTimestamp() }));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo_clients/1'), { data: '{}' }));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo_clients/1'), valid('staff', 'x'.repeat(900_001))));
  });

  it('X08 membro cria e atualiza fluxo_clients/{id} com payload válido', async () => {
    await assertSucceeds(setDoc(doc(dbOf('staff'), 'fluxo_clients/3'), valid('staff', '{"id":3,"name":"Novo"}'))); // create
    await assertSucceeds(setDoc(doc(dbOf('ceo'), 'fluxo_clients/3'), valid('ceo', '{"id":3,"name":"Editado"}'))); // update
    await assertSucceeds(setDoc(doc(dbOf('ceo'), 'fluxo/meetings'), valid('ceo', '[{"id":1}]')));
  });

  it('X09 membro não lê nem grava fluxo/<id fora da lista>, subcoleção nem o routineId de quem não tem conta', async () => {
    const db = dbOf('ceo');
    await assertDenied(getDoc(doc(db, 'fluxo/settings')));
    await assertDenied(setDoc(doc(db, 'fluxo/settings'), valid('ceo', '{}')));
    await assertDenied(setDoc(doc(db, 'fluxo/routine-x'), valid('ceo', EMPTY_ROUTINE)));
    await assertDenied(getDoc(doc(db, 'fluxo/tasks/historico/1')));
    await assertDenied(setDoc(doc(db, 'fluxo/tasks/historico/1'), valid('ceo')));
    await assertDenied(setDoc(doc(db, 'fluxo_clients/1/notas/1'), valid('ceo')));
    await assertDenied(getDoc(doc(db, 'fluxo/routine_Luiza')));
  });

  it('X10 perfil desativado com a sessão aberta: o mesmo contexto passa a ser negado', async () => {
    const staff = userByKey('staff');
    const db = dbOf('staff');
    await assertSucceeds(getDoc(doc(db, 'fluxo/tasks')));
    await assertSucceeds(setDoc(doc(db, 'fluxo/tasks'), valid('staff')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `fluxo_users/${staff.uid}`), { active: false });
    });
    await assertDenied(getDoc(doc(db, 'fluxo/tasks')));
    await assertDenied(setDoc(doc(db, 'fluxo/tasks'), valid('staff')));
    await assertDenied(getDoc(doc(db, 'fluxo/routine_Vinicius')));
  });

  it('X11 troca de routineId no perfil muda a rotina acessível na hora', async () => {
    const staff = userByKey('staff');
    const db = dbOf('staff');
    await assertSucceeds(getDoc(doc(db, 'fluxo/routine_Vinicius')));
    await assertDenied(getDoc(doc(db, 'fluxo/routine_Luiza')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `fluxo_users/${staff.uid}`), { routineId: 'routine_Luiza' });
    });
    await assertDenied(getDoc(doc(db, 'fluxo/routine_Vinicius')));
    await assertSucceeds(getDoc(doc(db, 'fluxo/routine_Luiza')));
    await assertSucceeds(setDoc(doc(db, 'fluxo/routine_Luiza'), valid('staff', EMPTY_ROUTINE)));
  });

  it('X12 perfil sem active ou com active em texto não é membro (falha fechada)', async () => {
    for (const uid of [BROKEN_NO_ACTIVE, BROKEN_ACTIVE_STRING]) {
      const db = dbOfUid(uid);
      await assertDenied(getDoc(doc(db, 'fluxo/tasks')));
      await assertDenied(getDoc(doc(db, 'fluxo/routine_Vinicius')));
      await assertDenied(setDoc(doc(db, 'fluxo/tasks'), validFor(uid)));
      await assertDenied(getDocs(collection(db, 'fluxo_users')));
    }
  });

  it('X13 listar a coleção fluxo inteira → nega (só get por documento permitido)', async () => {
    await assertDenied(getDocs(collection(dbOf('ceo'), 'fluxo')));
    await assertDenied(getDocs(collection(dbOf('staff'), 'fluxo')));
    await assertDenied(getDocs(collection(dbOf('inactive'), 'fluxo')));
    await assertDenied(getDocs(collection(anonDb(), 'fluxo')));
  });

  it('X14 dono lê e CRIA a própria rotina que ainda não existe; a de outro continua negada', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await deleteDoc(doc(db, 'fluxo/routine_Vinicius'));
      await deleteDoc(doc(db, 'fluxo/routine'));
      await deleteDoc(doc(db, 'fluxo/routine_Luiza'));
    });
    // staff: a própria rotina inexistente lê como "não existe" (sem erro) e pode ser criada
    const staffRoutine = doc(dbOf('staff'), 'fluxo/routine_Vinicius');
    const staffSnap = await assertSucceeds(getDoc(staffRoutine));
    expect(staffSnap.exists()).toBe(false);
    await assertSucceeds(setDoc(staffRoutine, valid('staff', EMPTY_ROUTINE)));
    // CEO: rotina compartilhada `routine`, também inexistente (criada por Júlia, lida por Bruno)
    const sharedSnap = await assertSucceeds(getDoc(doc(dbOf('ceo'), 'fluxo/routine')));
    expect(sharedSnap.exists()).toBe(false);
    await assertSucceeds(setDoc(doc(dbOf('ceo2'), 'fluxo/routine'), valid('ceo2', EMPTY_ROUTINE)));
    await assertSucceeds(getDoc(doc(dbOf('ceo'), 'fluxo/routine')));
    // rotina inexistente de outra pessoa: nem ler nem criar
    await assertDenied(getDoc(doc(dbOf('staff'), 'fluxo/routine_Luiza')));
    await assertDenied(setDoc(doc(dbOf('staff'), 'fluxo/routine_Luiza'), valid('staff', EMPTY_ROUTINE)));
    await assertDenied(setDoc(doc(dbOf('ceo'), 'fluxo/routine_Luiza'), valid('ceo', EMPTY_ROUTINE)));
  });

  it('X15 documento legado { data }: setDoc merge com payload completo → permite; atualização parcial → nega', async () => {
    const ceo = userByKey('ceo');
    const tasks = doc(dbOf('ceo'), 'fluxo/tasks'); // semeado só com { data } (sem updatedBy/updatedAt)
    // parciais sobre o legado: o documento resultante não tem updatedBy/updatedAt válidos
    await assertDenied(updateDoc(tasks, { data: '[{"id":2}]' }));
    await assertDenied(setDoc(tasks, { data: '[{"id":2}]' }, { merge: true }));
    await assertDenied(updateDoc(tasks, { data: '[{"id":2}]', updatedBy: ceo.uid })); // falta updatedAt
    // payload completo com merge:true passa a valer sobre o legado
    await assertSucceeds(setDoc(tasks, valid('ceo', '[{"id":3}]'), { merge: true }));
    // com o documento já no formato novo, atualização completa passa...
    await assertSucceeds(updateDoc(tasks, validFor(ceo.uid, '[{"id":4}]')));
    // ...mas atualização só de data herda o updatedAt antigo (≠ request.time): o app deve sempre gravar o payload inteiro
    await assertDenied(updateDoc(tasks, { data: '[{"id":5}]' }));
  });

  it('X16 helper assertDenied é estrito: operação permitida ou erro que não é permission-denied falham o teste', async () => {
    const db = dbOf('ceo');
    // operação permitida
    await expect(assertDenied(getDoc(doc(db, 'fluxo/tasks')))).rejects.toThrow(/foi permitida/);
    // erros sintéticos de outro tipo (mesmo com a palavra "permission denied" na mensagem)
    await expect(assertDenied(Promise.reject(new Error('boom')))).rejects.toThrow(/outro erro/);
    await expect(assertDenied(Promise.reject(Object.assign(new Error('permission denied'), { code: 'invalid-argument' })))).rejects.toThrow(/outro erro/);
    // as variantes do código de permissão negada são aceitas
    await assertDenied(Promise.reject(Object.assign(new Error('x'), { code: 'permission-denied' })));
    await assertDenied(Promise.reject(Object.assign(new Error('x'), { code: 'PERMISSION_DENIED' })));
    // negação real das regras
    await assertDenied(getDoc(doc(anonDb(), 'fluxo/tasks')));
  });

  it('X17 data multibyte: o limite das regras conta caracteres; o erro do backend não é permission-denied', async () => {
    // 600 000 caracteres "ã" = ~1,2 MB em UTF-8: as regras deixam passar (≤ 900 000 caracteres),
    // mas o Firestore recusa o documento grande. O assertDenied estrito não pode tratar isso como "regra negou".
    const tasks = doc(dbOf('ceo'), 'fluxo/tasks');
    await expect(assertDenied(setDoc(tasks, valid('ceo', 'ã'.repeat(600_000))))).rejects.toThrow(/outro erro/);
  });
});

describe('Kanban Comercial — fluxo_deals (spec kanban-comercial §7.1)', () => {
  const id = '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b10';
  const otherId = '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b11';
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `fluxo_deals/${id}`), valid('ceo', '{}'));
    });
  });

  it('K01 anônimo lê, lista, cria e apaga → nega', async () => {
    const db = anonDb();
    await assertDenied(getDoc(doc(db, `fluxo_deals/${id}`)));
    await assertDenied(getDocs(collection(db, 'fluxo_deals')));
    await assertDenied(setDoc(doc(db, `fluxo_deals/${otherId}`), valid('ceo', '{}')));
    await assertDenied(setDoc(doc(db, `fluxo_deals/${id}`), valid('ceo', '{}')));
    await assertDenied(deleteDoc(doc(db, `fluxo_deals/${id}`)));
  });

  it('K02 sem perfil e inativo leem, listam, criam e apagam → nega', async () => {
    for (const key of ['noprofile', 'inactive'] as const) {
      const db = dbOf(key);
      await assertDenied(getDoc(doc(db, `fluxo_deals/${id}`)));
      await assertDenied(getDocs(collection(db, 'fluxo_deals')));
      await assertDenied(setDoc(doc(db, `fluxo_deals/${otherId}`), valid(key, '{}')));
      await assertDenied(setDoc(doc(db, `fluxo_deals/${id}`), valid(key, '{}')));
      await assertDenied(deleteDoc(doc(db, `fluxo_deals/${id}`)));
    }
  });

  it('K03 CEO e equipe leem, listam e criam → permite', async () => {
    for (const key of ['ceo', 'staff'] as const) {
      const db = dbOf(key);
      await assertSucceeds(getDoc(doc(db, `fluxo_deals/${id}`)));
      await assertSucceeds(getDocs(collection(db, 'fluxo_deals')));
      await assertSucceeds(setDoc(doc(db, `fluxo_deals/${key === 'ceo' ? otherId : '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b12'}`), valid(key, '{}')));
    }
  });

  it('K04 criação e atualização com payload inválido → nega', async () => {
    const db = dbOf('ceo');
    const uid = userByKey('ceo').uid;
    const payloads = [
      { data: '{}', updatedAt: serverTimestamp() },
      { ...valid('ceo', '{}'), updatedBy: userByKey('staff').uid },
      { ...valid('ceo', '{}'), updatedAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) },
      { ...valid('ceo', '{}'), extra: true },
      { data: 123, updatedBy: uid, updatedAt: serverTimestamp() },
      valid('ceo', 'x'.repeat(900_001)),
    ];
    for (const payload of payloads) {
      await assertDenied(setDoc(doc(db, `fluxo_deals/${otherId}`), payload));
      await assertDenied(setDoc(doc(db, `fluxo_deals/${id}`), payload));
    }
  });

  it('K05 equipe atualiza oportunidade do CEO → permite', async () => {
    await assertSucceeds(setDoc(doc(dbOf('staff'), `fluxo_deals/${id}`), valid('staff', '{"updated":true}')));
  });

  it('K06 membro apaga oportunidade → permite', async () => {
    await assertSucceeds(deleteDoc(doc(dbOf('staff'), `fluxo_deals/${id}`)));
  });

  it('K07 ID inválido e subcoleção → nega; ID no limite (64 caracteres, _ e -) → permite', async () => {
    const db = dbOf('ceo');
    for (const invalidId of ['com espaço', 'com.ponto', 'a'.repeat(65)]) {
      await assertDenied(setDoc(doc(db, `fluxo_deals/${invalidId}`), valid('ceo', '{}')));
    }
    await assertDenied(setDoc(doc(db, `fluxo_deals/${id}/x/y`), valid('ceo', '{}')));
    await assertSucceeds(setDoc(doc(db, `fluxo_deals/${'a'.repeat(64)}`), valid('ceo', '{}')));
    await assertSucceeds(setDoc(doc(db, 'fluxo_deals/a_B-9'), valid('ceo', '{}')));
  });
});

describe('Social Media — fluxo_sm_posts e fluxo_sm_reviews (spec social-media §7.1)', () => {
  const id = '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b20';
  const otherId = '6f1c2b1e-3d0a-4c56-9a43-1f0e2d7c9b21';
  const collections = ['fluxo_sm_posts', 'fluxo_sm_reviews'] as const;
  const invalidPayloads = () => [
    { data: '{}', updatedAt: serverTimestamp() },
    { ...valid('ceo', '{}'), updatedBy: userByKey('staff').uid },
    { ...valid('ceo', '{}'), updatedAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) },
    { ...valid('ceo', '{}'), extra: true },
    { ...valid('ceo', '{}'), data: 123 },
    valid('ceo', 'x'.repeat(900_001)),
  ];

  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (const name of collections) {
        await setDoc(doc(ctx.firestore(), `${name}/${id}`), valid('ceo', '{}'));
      }
    });
  });

  it('SM01 anônimo, sem perfil e inativo não acessam posts nem decisões', async () => {
    for (const [db, payload] of [
      [anonDb(), valid('ceo', '{}')],
      [dbOf('noprofile'), valid('noprofile', '{}')],
      [dbOf('inactive'), valid('inactive', '{}')],
    ] as const) {
      for (const name of collections) {
        await assertDenied(getDoc(doc(db, `${name}/${id}`)));
        await assertDenied(getDocs(collection(db, name)));
        await assertDenied(setDoc(doc(db, `${name}/${otherId}`), payload));
        await assertDenied(updateDoc(doc(db, `${name}/${id}`), payload));
        await assertDenied(deleteDoc(doc(db, `${name}/${id}`)));
      }
    }
  });

  it('SM02 CEO e equipe leem, listam, criam, atualizam e apagam posts', async () => {
    for (const key of ['ceo', 'staff'] as const) {
      const db = dbOf(key);
      await assertSucceeds(getDoc(doc(db, `fluxo_sm_posts/${id}`)));
      await assertSucceeds(getDocs(collection(db, 'fluxo_sm_posts')));
      await assertSucceeds(setDoc(doc(db, `fluxo_sm_posts/${otherId}`), valid(key, '{}')));
      await assertSucceeds(updateDoc(doc(db, `fluxo_sm_posts/${otherId}`), valid(key, '{"updated":true}')));
      await assertSucceeds(deleteDoc(doc(db, `fluxo_sm_posts/${otherId}`)));
    }
  });

  it('SM03 criação e atualização de post com payload inválido são negadas', async () => {
    const db = dbOf('ceo');
    for (const payload of invalidPayloads()) {
      await assertDenied(setDoc(doc(db, `fluxo_sm_posts/${otherId}`), payload));
      await assertDenied(setDoc(doc(db, `fluxo_sm_posts/${id}`), payload));
    }
  });

  it('SM04 IDs inválidos e subcoleções negados; limite e caracteres válidos permitidos', async () => {
    const db = dbOf('ceo');
    for (const name of collections) {
      for (const badId of ['com espaço', 'com.ponto', 'a'.repeat(65)]) {
        await assertDenied(setDoc(doc(db, `${name}/${badId}`), valid('ceo', '{}')));
      }
      await assertDenied(setDoc(doc(db, `${name}/${id}/x/y`), valid('ceo', '{}')));
      await assertSucceeds(setDoc(doc(db, `${name}/${'a'.repeat(62)}_-`), valid('ceo', '{}')));
      await assertSucceeds(setDoc(doc(db, `${name}/a_B-9`), valid('ceo', '{}')));
    }
  });

  it('SM05 equipe não cria, atualiza ou apaga decisão', async () => {
    const db = dbOf('staff');
    await assertDenied(setDoc(doc(db, `fluxo_sm_reviews/${otherId}`), valid('staff', '{}')));
    await assertDenied(updateDoc(doc(db, `fluxo_sm_reviews/${id}`), valid('staff', '{}')));
    await assertDenied(deleteDoc(doc(db, `fluxo_sm_reviews/${id}`)));
  });

  it('SM06 ambos CEOs criam, atualizam e apagam decisão', async () => {
    for (const key of ['ceo', 'ceo2'] as const) {
      const db = dbOf(key);
      const review = doc(db, `fluxo_sm_reviews/${otherId}`);
      await assertSucceeds(setDoc(review, valid(key, '{}')));
      await assertSucceeds(updateDoc(review, valid(key, '{"updated":true}')));
      await assertSucceeds(deleteDoc(review));
    }
  });

  it('SM07 CEO não cria nem atualiza decisão com payload inválido', async () => {
    const db = dbOf('ceo');
    for (const payload of invalidPayloads()) {
      await assertDenied(setDoc(doc(db, `fluxo_sm_reviews/${otherId}`), payload));
      await assertDenied(setDoc(doc(db, `fluxo_sm_reviews/${id}`), payload));
    }
  });

  it('SM08 CEO desativado ou com role inválido não grava nem apaga decisão', async () => {
    const db = dbOf('ceo');
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), `fluxo_users/${userByKey('ceo').uid}`), { active: false });
    });
    await assertDenied(setDoc(doc(db, `fluxo_sm_reviews/${otherId}`), valid('ceo', '{}')));
    await assertDenied(updateDoc(doc(db, `fluxo_sm_reviews/${id}`), valid('ceo', '{}')));
    await assertDenied(deleteDoc(doc(db, `fluxo_sm_reviews/${id}`)));
    for (const role of [deleteField(), ['ceo'], 'CEO']) {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await updateDoc(doc(ctx.firestore(), `fluxo_users/${userByKey('ceo').uid}`), { active: true, role });
      });
      await assertDenied(setDoc(doc(db, `fluxo_sm_reviews/${otherId}`), valid('ceo', '{}')));
    }
  });

  it('SM09 equipe lê e lista decisões', async () => {
    const db = dbOf('staff');
    await assertSucceeds(getDoc(doc(db, `fluxo_sm_reviews/${id}`)));
    await assertSucceeds(getDocs(collection(db, 'fluxo_sm_reviews')));
  });
});

describe('Semana do Cliente — fluxo_cw_profiles e fluxo_cw_weeks (spec semana-do-cliente §7.1)', () => {
  const paths = ['fluxo_cw_profiles/1', 'fluxo_cw_weeks/2026-12-07_1'];
  const seed = async () => env.withSecurityRulesDisabled(async (ctx) => {
    for (const path of paths) await setDoc(doc(ctx.firestore(), path), valid('ceo', '{}'));
  });

  it('CW01 anônimo, sem perfil e inativo não acessam as coleções', async () => {
    await seed();
    for (const key of ['anon', 'noprofile', 'inactive'] as const) {
      const db = key === 'anon' ? anonDb() : dbOf(key);
      const payload = key === 'anon' ? valid('ceo', '{}') : valid(key, '{}');
      for (const path of paths) {
        const [name, id] = path.split('/');
        await assertDenied(getDoc(doc(db, path)));
        await assertDenied(getDocs(collection(db, name!)));
        await assertDenied(setDoc(doc(db, `${name}/${id}-novo`), payload));
        await assertDenied(updateDoc(doc(db, path), payload));
        await assertDenied(deleteDoc(doc(db, path)));
      }
    }
  });

  it('CW02 membros ativos leem, listam, criam e editam', async () => {
    for (const key of ['ceo', 'staff'] as const) {
      const db = dbOf(key);
      for (const base of paths) {
        const path = `${base}-${key}`;
        await assertSucceeds(setDoc(doc(db, path), valid(key, '{}')));
        await assertSucceeds(getDoc(doc(db, path)));
        await assertSucceeds(getDocs(collection(db, path.split('/')[0]!)));
        await assertSucceeds(updateDoc(doc(db, path), valid(key, '{"editado":true}')));
      }
    }
  });

  it('CW03 payload inválido é negado em criação e edição', async () => {
    await seed();
    const db = dbOf('ceo');
    const payloads = [
      { data: '{}', updatedAt: serverTimestamp() },
      { ...valid('ceo'), updatedBy: userByKey('staff').uid },
      { ...valid('ceo'), updatedAt: Timestamp.fromDate(new Date('2020-01-01T00:00:00Z')) },
      { ...valid('ceo'), extra: true },
      { ...valid('ceo'), data: 123 },
      valid('ceo', 'x'.repeat(900_001)),
    ];
    for (const path of paths) for (const payload of payloads) {
      await assertDenied(setDoc(doc(db, `${path}-novo`), payload));
      await assertDenied(setDoc(doc(db, path), payload));
    }
  });

  it('CW04 valida ids, limites e subcoleções', async () => {
    const db = dbOf('ceo');
    const limit = 'a'.repeat(62) + '_-';
    for (const id of ['com espaço', 'com.ponto', 'a'.repeat(65)])
      await assertDenied(setDoc(doc(db, `fluxo_cw_profiles/${id}`), valid('ceo')));
    for (const id of ['1733500000123', '2026-12-07', '2026-12-07_', '2026-12-07_a.b', '2026-1-07_1', 'x_1', `2026-12-07_${'a'.repeat(65)}`])
      await assertDenied(setDoc(doc(db, `fluxo_cw_weeks/${id}`), valid('ceo')));
    for (const path of paths) {
      await assertDenied(getDoc(doc(db, `${path}/sub/1`)));
      await assertDenied(setDoc(doc(db, `${path}/sub/1`), valid('ceo')));
    }
    await assertSucceeds(setDoc(doc(db, `fluxo_cw_profiles/${limit}`), valid('ceo')));
    await assertSucceeds(setDoc(doc(db, `fluxo_cw_weeks/2026-12-07_${limit}`), valid('ceo')));
  });

  it('CW05 ninguém apaga ficha ou semana existentes', async () => {
    await seed();
    for (const key of ['ceo', 'staff'] as const)
      for (const path of paths) await assertDenied(deleteDoc(doc(dbOf(key), path)));
  });

  it('CW06 equipe consulta semanas do intervalo do app', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      for (const id of ['2026-11-16_1', '2026-11-23_1', '2026-12-07_1', '2027-01-04_1'])
        await setDoc(doc(ctx.firestore(), `fluxo_cw_weeks/${id}`), valid('ceo', '{}'));
    });
    const db = dbOf('staff');
    const result = await assertSucceeds(getDocs(query(collection(db, 'fluxo_cw_weeks'),
      where(documentId(), '>=', '2026-11-23'), where(documentId(), '<', '2027-01-04'))));
    expect(result.docs.map((item) => item.id)).toEqual(['2026-11-23_1', '2026-12-07_1']);
  });

  it('CW08 equipe cria, edita e reativa fichas', async () => {
    const db = dbOf('staff');
    const path = 'fluxo_cw_profiles/1';
    await assertSucceeds(setDoc(doc(db, path), { ...valid('staff'), active: true }));
    await assertSucceeds(setDoc(doc(db, 'fluxo_cw_profiles/2'), valid('staff')));
    await assertSucceeds(setDoc(doc(db, path), { ...valid('staff', '{"editado":true}'), active: true }));
    await assertSucceeds(setDoc(doc(db, path), valid('staff')));
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path), { ...valid('ceo'), active: false });
    });
    await assertSucceeds(setDoc(doc(db, path), { ...valid('staff'), active: true }));
  });

  it('CW09 somente CEO cria ou edita ficha com active false', async () => {
    const path = 'fluxo_cw_profiles/1';
    const staff = dbOf('staff');
    const ceo = dbOf('ceo');
    await assertDenied(setDoc(doc(staff, path), { ...valid('staff'), active: false }));
    await assertSucceeds(setDoc(doc(staff, path), { ...valid('staff'), active: true }));
    await assertDenied(setDoc(doc(staff, path), { ...valid('staff'), active: false }));
    await assertSucceeds(setDoc(doc(ceo, 'fluxo_cw_profiles/2'), { ...valid('ceo'), active: false }));
    await assertSucceeds(setDoc(doc(ceo, path), { ...valid('ceo'), active: false }));
  });

  it('CW10 rejeita active inválido, chave extra e active em semana', async () => {
    for (const key of ['ceo', 'staff'] as const) {
      const db = dbOf(key);
      for (const active of ['false', 0, null])
        await assertDenied(setDoc(doc(db, 'fluxo_cw_profiles/1'), { ...valid(key), active }));
      await assertDenied(setDoc(doc(db, 'fluxo_cw_profiles/1'), { ...valid(key), active: true, foo: 1 }));
      await assertDenied(setDoc(doc(db, 'fluxo_cw_weeks/2026-12-07_1'), { ...valid(key), active: true }));
    }
  });
});
