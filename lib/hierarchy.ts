// Helpers puros para montar a árvore de tarefas a partir do campo `parent`.
import type { CUTask } from './types.ts';

export interface TaskNode {
  task: CUTask;
  children: TaskNode[];
}

/**
 * Monta a floresta (lista de raízes) a partir de `parent`.
 * Raiz = task sem `parent` OU cujo `parent` não está presente no conjunto.
 * Preserva a ordem original dentro de cada nível.
 */
export function buildForest(tasks: CUTask[]): TaskNode[] {
  const present = new Set(tasks.map((t) => t.id));
  const nodes = new Map<string, TaskNode>();
  for (const t of tasks) nodes.set(t.id, { task: t, children: [] });

  const roots: TaskNode[] = [];
  for (const t of tasks) {
    const node = nodes.get(t.id) as TaskNode;
    const pid = t.parent;
    if (pid && present.has(pid)) {
      (nodes.get(pid) as TaskNode).children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export interface FlatRow {
  task: CUTask;
  depth: number;
  hasChildren: boolean;
}

/** Achata a floresta em linhas com profundidade (para renderização/tabela). */
export function flattenForest(forest: TaskNode[], depth = 0): FlatRow[] {
  const out: FlatRow[] = [];
  for (const n of forest) {
    out.push({ task: n.task, depth, hasChildren: n.children.length > 0 });
    if (n.children.length > 0) out.push(...flattenForest(n.children, depth + 1));
  }
  return out;
}

/** Índice id → nó, percorrendo toda a floresta. */
export function indexForest(forest: TaskNode[]): Map<string, TaskNode> {
  const m = new Map<string, TaskNode>();
  const walk = (ns: TaskNode[]) => {
    for (const n of ns) {
      m.set(n.task.id, n);
      walk(n.children);
    }
  };
  walk(forest);
  return m;
}

/**
 * Ids das FOLHAS sob um nó (itens de trabalho com horas).
 * Se o próprio nó for folha, retorna o id dele.
 */
export function leafIdsUnder(node: TaskNode): string[] {
  if (node.children.length === 0) return [node.task.id];
  return node.children.flatMap(leafIdsUnder);
}

/** Conjunto de ids que são "pais" (têm ao menos um filho no conjunto dado). */
export function parentIds(tasks: CUTask[]): Set<string> {
  const present = new Set(tasks.map((t) => t.id));
  const parents = new Set<string>();
  for (const t of tasks) {
    if (t.parent && present.has(t.parent)) parents.add(t.parent);
  }
  return parents;
}
