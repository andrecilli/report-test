'use client';

import { useEffect, useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGetTasks } from '@/lib/client-api.ts';
import type { CUTask } from '@/lib/types.ts';
import { msToHHMMSS, tsToDateBR } from '@/lib/utils.ts';
import { Spinner } from '@/components/ui/Spinner.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const SEM_CATEGORIA = 'Sem categoria';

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
    apiGetTasks(formData.listId, formData.dateStart, formData.dateEnd)
      .then((t) => {
        if (!active) return;
        setTasks(t);
        setAvailableTasks(t);
        // remove seleções que não existem mais na lista carregada
        const ids = new Set(t.map((x) => x.id));
        const kept = formData.selectedTaskIds.filter((id) => ids.has(id));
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

  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    updateForm({ selectedTaskIds: Array.from(next) });
  }

  function setMany(ids: string[], on: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    updateForm({ selectedTaskIds: Array.from(next) });
  }

  // Agrupa por primeira tag.
  const groups = new Map<string, CUTask[]>();
  for (const t of tasks) {
    const key = t.tags[0]?.name ?? SEM_CATEGORIA;
    const arr = groups.get(key) ?? [];
    arr.push(t);
    groups.set(key, arr);
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-just-dark">2. Selecionar Tarefas</h2>
          <p className="text-sm text-gray-500">
            Tarefas concluídas no período, agrupadas por tag.
          </p>
        </div>
        <div className="flex-none text-right">
          <span className="rounded-full bg-just-dark px-3 py-1 text-sm font-medium text-white">
            {formData.selectedTaskIds.length} selecionada
            {formData.selectedTaskIds.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {loading ? <Spinner size={24} label="Carregando tarefas…" /> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

      {!loading && !error && tasks.length === 0 ? (
        <Alert variant="info">
          Nenhuma tarefa encontrada para esta lista/período.
        </Alert>
      ) : null}

      {!loading && tasks.length > 0 ? (
        <div className="flex gap-3 text-sm">
          <button
            type="button"
            className="text-just-dark underline hover:no-underline"
            onClick={() => setMany(tasks.map((t) => t.id), true)}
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
        {Array.from(groups).map(([tag, items]) => {
          const groupIds = items.map((t) => t.id);
          const allOn = groupIds.every((id) => selected.has(id));
          return (
            <div key={tag}>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                  {tag} <span className="text-gray-400">({items.length})</span>
                </h3>
                <button
                  type="button"
                  className="text-xs text-just-dark underline hover:no-underline"
                  onClick={() => setMany(groupIds, !allOn)}
                >
                  {allOn ? 'Desmarcar grupo' : 'Marcar grupo'}
                </button>
              </div>

              <ul className="divide-y divide-just-border rounded-card border border-just-border">
                {items.map((t) => {
                  const isOn = selected.has(t.id);
                  const anexos = t.attachments?.length ?? 0;
                  return (
                    <li key={t.id}>
                      <label className="flex cursor-pointer items-start gap-3 p-3 hover:bg-gray-50">
                        <input
                          type="checkbox"
                          className="mt-1 h-4 w-4 accent-just-accent"
                          checked={isOn}
                          onChange={() => toggle(t.id)}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-just-dark">
                            {t.name}
                          </p>
                          <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500">
                            <span>
                              {t.assignees.map((a) => a.username).join(', ') || 'Sem responsável'}
                            </span>
                            <span>⏱ {msToHHMMSS(t.time_spent ?? 0)}</span>
                            {t.date_done ? <span>✓ {tsToDateBR(t.date_done)}</span> : null}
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
