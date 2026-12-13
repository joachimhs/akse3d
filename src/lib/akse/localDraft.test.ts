import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  saveDraft,
  loadDraft,
  clearDraft,
  listDrafts,
  draftFromProject,
  projectFromDraft,
  draftAge,
  suspendDraftSaves,
  resumeDraftSaves,
  type AkseDraft,
} from './localDraft.ts';

/** Minimal localStorage, med mulighet for å simulere at lageret er fullt. */
class FakeStorage {
  map = new Map<string, string>();
  /** Over denne grensen kaster setItem, som i en ekte nettleser. */
  limit = Infinity;

  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
  setItem(k: string, v: string) {
    const used = [...this.map.entries()]
      .filter(([key]) => key !== k)
      .reduce((n, [, val]) => n + val.length, 0);
    if (used + v.length > this.limit) {
      const err = new Error('QuotaExceededError');
      err.name = 'QuotaExceededError';
      throw err;
    }
    this.map.set(k, v);
  }
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
  // defineProperty, ikke tilordning: én av testene bytter localStorage ut med
  // en getter som kaster, og da ville en vanlig tilordning feilet her etterpå.
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: storage,
  });
  resumeDraftSaves();
});

function draft(projectId: string, over: Partial<AkseDraft> = {}): AkseDraft {
  return {
    projectId,
    projectName: 'Robot',
    project: JSON.stringify({ id: projectId, name: 'Robot', shapes: [{ id: 'a' }] }),
    shapeCount: 1,
    savedAt: Date.now(),
    ...over,
  };
}

test('kladd kan lagres og hentes igjen', () => {
  saveDraft(draft('p1'));
  const hentet = loadDraft('p1');
  assert.ok(hentet);
  assert.equal(hentet!.projectId, 'p1');
  assert.equal(hentet!.shapeCount, 1);
});

test('savedAt settes ved skriving, ikke av kalleren', () => {
  const før = Date.now();
  saveDraft(draft('p1', { savedAt: 0 }));
  assert.ok(loadDraft('p1')!.savedAt >= før);
});

test('kladd for ukjent prosjekt gir null', () => {
  assert.equal(loadDraft('finnes-ikke'), null);
});

test('clearDraft fjerner bare sin egen kladd', () => {
  saveDraft(draft('p1'));
  saveDraft(draft('p2'));
  clearDraft('p1');
  assert.equal(loadDraft('p1'), null);
  assert.ok(loadDraft('p2'));
});

test('for gammel kladd leveres ikke, og ryddes bort', () => {
  const gammel = 1000 * 60 * 60 * 24 * 31;  // 31 dager
  saveDraft(draft('p1'));
  // Skriv savedAt bakover direkte: saveDraft stempler alltid med «nå».
  const lagret = JSON.parse(storage.getItem('akse.draft.p1')!);
  lagret.savedAt = Date.now() - gammel;
  storage.map.set('akse.draft.p1', JSON.stringify(lagret));

  assert.equal(loadDraft('p1'), null);
  assert.equal(storage.getItem('akse.draft.p1'), null);
});

test('listDrafts gir nyeste først, og ser bort fra fremmede nøkler', () => {
  saveDraft(draft('gammel'));
  const lagret = JSON.parse(storage.getItem('akse.draft.gammel')!);
  lagret.savedAt = Date.now() - 60_000;
  storage.map.set('akse.draft.gammel', JSON.stringify(lagret));
  saveDraft(draft('ny'));
  storage.map.set('akse-locale', 'no');
  storage.map.set('noe-annet', '{}');

  const liste = listDrafts();
  assert.deepEqual(liste.map((d) => d.projectId), ['ny', 'gammel']);
});

test('fullt lager: eldste kladd vikes for den som skrives nå', () => {
  saveDraft(draft('gammel'));
  const lagret = JSON.parse(storage.getItem('akse.draft.gammel')!);
  lagret.savedAt = Date.now() - 60_000;
  storage.map.set('akse.draft.gammel', JSON.stringify(lagret));

  // Bare plass til én kladd om gangen.
  storage.limit = storage.getItem('akse.draft.gammel')!.length + 20;
  saveDraft(draft('ny'));

  assert.ok(loadDraft('ny'), 'den nye kladden skal ha fått plass');
  assert.equal(loadDraft('gammel'), null, 'den eldste skal ha veket');
});

test('fullt lager uten andre kladder gir opp i stedet for å kaste', () => {
  storage.limit = 10;
  assert.doesNotThrow(() => saveDraft(draft('p1')));
  assert.equal(loadDraft('p1'), null);
});

test('suspendDraftSaves stopper skriving til resume', () => {
  suspendDraftSaves();
  saveDraft(draft('p1'));
  assert.equal(loadDraft('p1'), null);
  resumeDraftSaves();
  saveDraft(draft('p1'));
  assert.ok(loadDraft('p1'));
});

test('utilgjengelig localStorage gir null i stedet for å kaste', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('blokkert av nettleseren'); },
  });
  assert.doesNotThrow(() => saveDraft(draft('p1')));
  assert.equal(loadDraft('p1'), null);
  assert.deepEqual(listDrafts(), []);
  // Rydd opp så etterfølgende tester får sin egen FakeStorage igjen.
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
});

test('tomt prosjekt gir ingen kladd — en tom kladd ville overskrevet en ekte', () => {
  assert.equal(draftFromProject({ id: 'p1', name: '', shapes: [] } as any), null);
  assert.equal(draftFromProject({ id: '', name: '', shapes: [{ id: 'a' }] } as any), null);
  assert.ok(draftFromProject({ id: 'p1', name: 'Robot', shapes: [{ id: 'a' }] } as any));
});

test('draftFromProject tar med navn og antall figurer', () => {
  const d = draftFromProject({ id: 'p1', name: 'Robot', shapes: [{ id: 'a' }, { id: 'b' }] } as any)!;
  assert.equal(d.projectName, 'Robot');
  assert.equal(d.shapeCount, 2);
  assert.equal(d.inCloud, undefined);
  assert.deepEqual(projectFromDraft(d)!.shapes.length, 2);
});

test('draftFromProject tar med inCloud når oppgitt og bevares gjennom save/load', () => {
  const d = draftFromProject({ id: 'p1', name: 'Robot', shapes: [{ id: 'a' }] } as any, true)!;
  assert.equal(d.inCloud, true);
  saveDraft(d);
  assert.equal(loadDraft('p1')!.inCloud, true);

  const localOnly = draftFromProject({ id: 'p2', name: 'Kladd', shapes: [{ id: 'a' }] } as any, false)!;
  assert.equal(localOnly.inCloud, false);
  saveDraft(localOnly);
  assert.equal(loadDraft('p2')!.inCloud, false);
});

test('projectFromDraft avviser ødelagt innhold', () => {
  assert.equal(projectFromDraft(draft('p1', { project: 'ikke json' })), null);
  assert.equal(projectFromDraft(draft('p1', { project: '{"id":"p1"}' })), null, 'uten shapes-array');
});

test('draftAge runder til nærmeste fornuftige enhet', () => {
  const nå = Date.now();
  assert.deepEqual(draftAge(nå, nå), { unit: 'now', value: 0 });
  assert.deepEqual(draftAge(nå - 5 * 60_000, nå), { unit: 'minutes', value: 5 });
  assert.deepEqual(draftAge(nå - 90 * 60_000, nå), { unit: 'hours', value: 2 });
  assert.deepEqual(draftAge(nå - 50 * 3600_000, nå), { unit: 'days', value: 2 });
});
