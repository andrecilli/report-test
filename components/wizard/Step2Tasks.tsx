'use client';

import { useEffect, useRef, useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGetTasks, apiGetTaskDetail } from '@/lib/client-api.ts';
import type { CUTask } from '@/lib/types.ts';
import {
  buildForest,
  flattenForest,
  indexForest,
  leafIdsUnder,
  type TaskNode,
} from '@/lib/hierarchy.ts';
import { msToHHMMSS, tsToDateBR } from '@/lib/utils.ts';
import { Spinner } from '@/components/ui/Spinner.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const SEM_CATEGORIA = 'Sem categoria';
const MAX_PARENT_ROUNDS = 4;

/** Carrega tasks da lista e busca, em rodadas, os pais ausentes (multinível). */
async function loadWithParents(
  listId: string,
  dateStart: string,
  dateEnd: string,
): Promise<CUTask[]> {
  const byId = new Map<string, CUTask>();
  for (const t of await apiGetTasks(listId, dateStart, dateEnd)) byId.set(t.id, t);

  for (let round = 0; round < MAX_PARENT_ROUNDS; round++) {
    const missing = Array.from(
      new Set(
        Array.from(byId.values())
          .map((t) => t.parent)
          .filter((p): p is string => p != null && p !== '' && !byId.has(p)),
      ),
    );
    if (missing.length === 0) break;
    const fetched = await Promise.all(
      missing.map((id) => apiGetTaskDetail(id).catch(() => null)),
    );
    let added = 0;
    for (const t of fetched) {
      if (t && !byId.has(t.id)) {
        byId.set(t.id, t);
        added++;
      }
    }
    if (added === 0) break;
  }
  return Array.from(byId.values());
}

/** Checkbox com suporte a estado indeterminado (parcial). */
function TriCheckbox({
  checked,
  indeterminate,
  onChange,
}: {
  checked: boolean;
  indeterminate: boolean;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked;
  }, [indeterminate, checked]);
  return (
    <input
      ref={ref}
      type="checkbox"
      className="mt-1 h-4 w-4 accent-just-accent"
      checked={checked}
      onChange={onChange}
    />
  );
}

// Ordenação dos grupos: "faturar" → "faturado" → demais (alfabética) → "Sem categoria".
function tagRank(tag: string): { rank: number; key: string } {
  if (tag === SEM_CATEGORIA) return { rank: 3, key: '' };
  const l = tag.toLowerCase();
  if (l === 'faturar') return { rank: 0, key: '' };
  if (l === 'faturado') return { rank: 1, key: '' };
  return { rank: 2, key: l };
}
function compareTags(a: string, b: string): number {
  const ra = tagRank(a);
  const rb = tagRank(b);
  if (ra.rank !== rb.rank) return ra.rank - rb.rank;
  return ra.key.localeCompare(rb.key, 'pt-BR');
}

// Define cor de texto (escuro/claro) conforme a luminância do fundo.
function textColorFor(bg: string): string {
  const m = /^#?([0-9a-fA-F]{6})$/.exec(bg.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? '#1a1a2e' : '#ffffff';
}

// Tag de status idêntica à do ClickUp (texto + cor).
function StatusBadge({ status }: { status: { status: string; color: string } }) {
  if (!status?.status) return null;
  const bg = status.color || '#6b7280';
  return (
    <span
      className="flex-none rounded-full px-2 py-0.5 text-[10px] font-medium"
      style={{ backgroundColor: bg, color: textColorFor(bg) }}
    >
      {status.status}
    </span>
  );
}

export function Step2Tasks() {
  const { formData, updateForm, setAvailableTasks } = useWizard();

  const [tasks, setTasks] = useState<CUTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!formData.listId) return;
    let active = true;
    /* eslint-disable react-hooks/set-state-in-effect -- loading antes do fetch */
    setLoading(true);
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    loadWithParents(formData.listId, formData.dateStart, formData.dateEnd)
      .then((all) => {
        if (!active) return;
        setTasks(all);
        setAvailableTasks(all);
        // mantém só seleções que ainda são folhas presentes
        const forest = buildForest(all);
        const leafIds = new Set(
          flattenForest(forest)
            .filter((r) => !r.hasChildren)
            .map((r) => r.task.id),
        );
        const kept = formData.selectedTaskIds.filter((id) => leafIds.has(id));
        if (kept.length !== formData.selectedTaskIds.length) {
          updateForm({ selectedTaskIds: kept });
        }
      })
      .catch((e) => active && setError((e as Error).message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.listId, formData.dateStart, formData.dateEnd]);

  const selected = new Set(formData.selectedTaskIds);
  const forest = buildForest(tasks);
  const index = indexForest(forest);
  const allLeafIds = flattenForest(forest)
    .filter((r) => !r.hasChildren)
    .map((r) => r.task.id);

  function setLeaves(ids: string[], on: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    updateForm({ selectedTaskIds: Array.from(next) });
  }

  function headerState(node: TaskNode) {
    const leaves = leafIdsUnder(node);
    const sel = leaves.filter((id) => selected.has(id));
    return {
      leaves,
      checked: sel.length > 0 && sel.length === leaves.length,
      indeterminate: sel.length > 0 && sel.length < leaves.length,
    };
  }

  // Agrupa raízes por tag (da própria raiz), preservando ordem.
  const groups = new Map<string, TaskNode[]>();
  for (const root of forest) {
    const tag = root.task.tags[0]?.name ?? SEM_CATEGORIA;
    const arr = groups.get(tag) ?? [];
    arr.push(root);
    groups.set(tag, arr);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-just-dark">2. Selecionar Tarefas</h2>
          <p className="text-sm text-gray-500">
            Tarefas do período, agrupadas por tag e organizadas pela hierarquia do ClickUp.
          </p>
        </div>
        <span className="flex-none rounded-full bg-just-dark px-3 py-1 text-sm font-medium text-white">
          {formData.selectedTaskIds.length} selecionada
          {formData.selectedTaskIds.length === 1 ? '' : 's'}
        </span>
      </div>

      {loading ? <Spinner size={24} label="Carregando tarefas e hierarquia…" /> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

      {!loading && !error && tasks.length === 0 ? (
        <Alert variant="info">Nenhuma tarefa encontrada para esta lista/período.</Alert>
      ) : null}

      {!loading && tasks.length > 0 ? (
        <div className="flex gap-3 text-sm">
          <button
            type="button"
            className="text-just-dark underline hover:no-underline"
            onClick={() => setLeaves(allLeafIds, true)}
          >
            Selecionar todas
          </button>
          <button
            type="button"
            className="text-just-accent underline hover:no-underline"
            onClick={() => updateForm({ selectedTaskIds: [] })}
          >
            Limpar seleção
          </button>
        </div>
      ) : null}

      <div className="space-y-5">
        {Array.from(groups)
          .sort((a, b) => compareTags(a[0], b[0]))
          .map(([tag, roots]) => {
          const groupLeaves = roots.flatMap((r) => leafIdsUnder(r));
          const allOn = groupLeaves.length > 0 && groupLeaves.every((id) => selected.has(id));
          const rows = roots.flatMap((r) => flattenForest([r]));
          return (
            <div key={tag}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                  {tag} <span className="text-gray-400">({groupLeaves.length})</span>
                </h3>
                <button
                  type="button"
                  className="text-xs text-just-dark underline hover:no-underline"
                  onClick={() => setLeaves(groupLeaves, !allOn)}
                >
                  {allOn ? 'Desmarcar grupo' : 'Marcar grupo'}
                </button>
              </div>

              <ul className="divide-y divide-just-border rounded-card border border-just-border">
                {rows.map(({ task, depth, hasChildren }) => {
                  const indent = { paddingLeft: 12 + depth * 22 };
                  if (hasChildren) {
                    const node = index.get(task.id) as TaskNode;
                    const st = headerState(node);
                    return (
                      <li key={task.id} className="bg-gray-50/60">
                        <label
                          className="flex cursor-pointer items-start gap-3 py-2.5 pr-3 hover:bg-gray-100"
                          style={indent}
                        >
                          <TriCheckbox
                            checked={st.checked}
                            indeterminate={st.indeterminate}
                            onChange={() => setLeaves(st.leaves, !st.checked)}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-just-dark">
                                {depth > 0 ? '↳ ' : ''}
                                {task.name}
                              </p>
                              <StatusBadge status={task.status} />
                            </div>
                            <span className="text-xs text-gray-400">
                              {st.leaves.length} subtarefa{st.leaves.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </label>
                      </li>
                    );
                  }
                  const isOn = selected.has(task.id);
                  const anexos = task.attachments?.length ?? 0;
                  return (
                    <li key={task.id}>
                      <label
                        className="flex cursor-pointer items-start gap-3 py-3 pr-3 hover:bg-gray-50"
                        style={indent}
                      >
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-just-accent"
                          checked={isOn}
                          onChange={() => setLeaves([task.id], !isOn)}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium text-just-dark">
                              {depth > 0 ? '↳ ' : ''}
                              {task.name}
                            </p>
                            <StatusBadge status={task.status} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
                            <span>
                              {task.assignees.map((a) => a.username).join(', ') ||
                                'Sem responsável'}
                            </span>
                            <span>⏱ {msToHHMMSS(task.time_spent ?? 0)}</span>
                            {task.date_done ? <span>✓ {tsToDateBR(task.date_done)}</span> : null}
                            {anexos > 0 ? <span>📎 {anexos}</span> : null}
                          </div>
                        </div>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
