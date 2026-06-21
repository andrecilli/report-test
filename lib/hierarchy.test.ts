import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForest,
  flattenForest,
  leafIdsUnder,
  indexForest,
  parentIds,
} from './hierarchy.ts';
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

// Árvore: A (raiz) → B, C ; B → D ; E órfã (pai ausente "X")
const tasks: CUTask[] = [
  t('A', null),
  t('B', 'A'),
  t('C', 'A'),
  t('D', 'B'),
  t('E', 'X'), // pai ausente → vira raiz
];

test('buildForest monta hierarquia e trata pai ausente como raiz', () => {
  const forest = buildForest(tasks);
  const rootIds = forest.map((n) => n.task.id).sort();
  assert.deepEqual(rootIds, ['A', 'E']);
  const a = forest.find((n) => n.task.id === 'A');
  assert.deepEqual(a?.children.map((c) => c.task.id).sort(), ['B', 'C']);
  const b = a?.children.find((c) => c.task.id === 'B');
  assert.deepEqual(b?.children.map((c) => c.task.id), ['D']);
});

test('flattenForest preserva profundidade e hasChildren', () => {
  const flat = flattenForest(buildForest(tasks));
  const byId = new Map(flat.map((r) => [r.task.id, r]));
  assert.equal(byId.get('A')?.depth, 0);
  assert.equal(byId.get('A')?.hasChildren, true);
  assert.equal(byId.get('B')?.depth, 1);
  assert.equal(byId.get('D')?.depth, 2);
  assert.equal(byId.get('D')?.hasChildren, false);
});

test('leafIdsUnder retorna apenas folhas', () => {
  const idx = indexForest(buildForest(tasks));
  assert.deepEqual(leafIdsUnder(idx.get('A') as never).sort(), ['C', 'D']); // A→C(folha), A→B→D(folha)
  assert.deepEqual(leafIdsUnder(idx.get('D') as never), ['D']);
});

test('parentIds identifica nós que são pais no conjunto', () => {
  assert.deepEqual([...parentIds(tasks)].sort(), ['A', 'B']);
});
