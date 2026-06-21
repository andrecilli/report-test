import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReportTasks, mapPool } from './report.ts';
import type { CUTask } from './types.ts';

function t(id: string, parent: string | null): CUTask {
  return {
    id,
    name: id,
    status: { status: '', color: '' },
    assignees: [],
    tags: [],
    parent,
  };
}

test('buildReportTasks inclui pai (cabeçalho) + folhas selecionadas', () => {
  const parent = t('P', null);
  const a = t('A', 'P');
  const b = t('B', 'P');
  const cache = new Map<string, CUTask>([
    ['A', a],
    ['B', b],
  ]);
  const available = [parent, a, b];
  const out = buildReportTasks(['A', 'B'], cache, available);
  assert.deepEqual(out.map((x) => x.id).sort(), ['A', 'B', 'P']);
  // o pai vem do availableTasks (não estava no cache)
  assert.ok(out.find((x) => x.id === 'P'));
});

test('buildReportTasks não descarta folha sem detalhe (fallback availableTasks)', () => {
  const parent = t('P', null);
  const a = t('A', 'P');
  const available = [parent, a];
  // cache vazio → resolve tudo pelo availableTasks
  const out = buildReportTasks(['A'], new Map(), available);
  assert.deepEqual(out.map((x) => x.id).sort(), ['A', 'P']);
});

test('buildReportTasks sem pai presente → folha vira raiz, sem cabeçalho', () => {
  const a = t('A', 'X'); // pai "X" ausente em cache e available
  const out = buildReportTasks(['A'], new Map([['A', a]]), [a]);
  assert.deepEqual(out.map((x) => x.id), ['A']);
});

test('buildReportTasks com 8 folhas mantém todas (regressão do bug)', () => {
  const parent = t('P', null);
  const leaves = Array.from({ length: 8 }, (_, i) => t(`L${i}`, 'P'));
  const available = [parent, ...leaves];
  const cache = new Map(leaves.map((l) => [l.id, l]));
  const out = buildReportTasks(
    leaves.map((l) => l.id),
    cache,
    available,
  );
  assert.equal(out.length, 9); // 1 pai + 8 folhas
  assert.equal(out.filter((x) => x.id === 'P').length, 1);
});

test('mapPool preserva ordem e respeita o limite', async () => {
  const items = [1, 2, 3, 4, 5];
  let active = 0;
  let maxActive = 0;
  const out = await mapPool(items, 2, async (n) => {
    active++;
    maxActive = Math.max(maxActive, active);
    await Promise.resolve();
    active--;
    return n * 10;
  });
  assert.deepEqual(out, [10, 20, 30, 40, 50]);
  assert.ok(maxActive <= 2, `maxActive=${maxActive}`);
});
