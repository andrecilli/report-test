'use client';

import { useEffect, useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGetWorkspaces, apiGetSpaces, apiGetLists } from '@/lib/client-api.ts';
import type { CUWorkspace, CUSpace, CUList } from '@/lib/types.ts';
import { Spinner } from '@/components/ui/Spinner.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const selectCls =
  'w-full rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none disabled:bg-gray-50 disabled:text-gray-400';
const labelCls = 'block text-sm font-medium text-just-dark mb-1';

export function Step1Board() {
  const { formData, updateForm } = useWizard();

  const [workspaces, setWorkspaces] = useState<CUWorkspace[]>([]);
  const [spaces, setSpaces] = useState<CUSpace[]>([]);
  const [lists, setLists] = useState<CUList[]>([]);

  const [loadingWs, setLoadingWs] = useState(false);
  const [loadingSp, setLoadingSp] = useState(false);
  const [loadingLs, setLoadingLs] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Carrega workspaces ao montar.
  useEffect(() => {
    let active = true;
    /* eslint-disable react-hooks/set-state-in-effect -- estado de loading antes do fetch assíncrono */
    setLoadingWs(true);
    setError(null);
    /* eslint-enable react-hooks/set-state-in-effect */
    apiGetWorkspaces()
      .then((ws) => {
        if (!active) return;
        setWorkspaces(ws);
        // Se só há 1 workspace, pré-seleciona.
        if (ws.length === 1 && !formData.workspaceId) {
          handleWorkspace(ws[0].id);
        }
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setLoadingWs(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleWorkspace(workspaceId: string) {
    updateForm({ workspaceId, spaceId: '', listId: '' });
    setSpaces([]);
    setLists([]);
    if (!workspaceId) return;
    setLoadingSp(true);
    setError(null);
    try {
      setSpaces(await apiGetSpaces(workspaceId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingSp(false);
    }
  }

  async function handleSpace(spaceId: string) {
    updateForm({ spaceId, listId: '' });
    setLists([]);
    if (!spaceId) return;
    setLoadingLs(true);
    setError(null);
    try {
      setLists(await apiGetLists(spaceId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoadingLs(false);
    }
  }

  function handleList(listId: string) {
    const list = lists.find((l) => l.id === listId);
    updateForm({
      listId,
      // auto-preenche o nome do projeto com o nome da lista
      projectName: list?.name ?? formData.projectName,
    });
  }

  // Agrupa listas por pasta para exibição.
  const semPasta = lists.filter((l) => !l.folderName);
  const pastas = Array.from(
    lists.reduce((map, l) => {
      if (l.folderName) {
        const arr = map.get(l.folderName) ?? [];
        arr.push(l);
        map.set(l.folderName, arr);
      }
      return map;
    }, new Map<string, CUList[]>()),
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-just-dark">1. Selecionar Board</h2>
        <p className="text-sm text-gray-500">
          Escolha o workspace, o space e a lista do ClickUp, e o período da entrega.
        </p>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {/* Workspace */}
      <div>
        <label className={labelCls}>
          Workspace {loadingWs ? <Spinner size={12} className="ml-1 align-middle" /> : null}
        </label>
        <select
          className={selectCls}
          value={formData.workspaceId}
          onChange={(e) => handleWorkspace(e.target.value)}
          disabled={loadingWs}
        >
          <option value="">Selecione…</option>
          {workspaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      {/* Space */}
      <div>
        <label className={labelCls}>
          Space {loadingSp ? <Spinner size={12} className="ml-1 align-middle" /> : null}
        </label>
        <select
          className={selectCls}
          value={formData.spaceId}
          onChange={(e) => handleSpace(e.target.value)}
          disabled={!formData.workspaceId || loadingSp}
        >
          <option value="">Selecione…</option>
          {spaces.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Lista */}
      <div>
        <label className={labelCls}>
          Lista {loadingLs ? <Spinner size={12} className="ml-1 align-middle" /> : null}
        </label>
        <select
          className={selectCls}
          value={formData.listId}
          onChange={(e) => handleList(e.target.value)}
          disabled={!formData.spaceId || loadingLs}
        >
          <option value="">Selecione…</option>
          {semPasta.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
          {pastas.map(([folder, items]) => (
            <optgroup key={folder} label={folder}>
              {items.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {/* Período */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className={labelCls}>Data início</label>
          <input
            type="date"
            className={selectCls}
            value={formData.dateStart}
            onChange={(e) => updateForm({ dateStart: e.target.value })}
          />
        </div>
        <div>
          <label className={labelCls}>Data fim</label>
          <input
            type="date"
            className={selectCls}
            value={formData.dateEnd}
            onChange={(e) => updateForm({ dateEnd: e.target.value })}
          />
        </div>
      </div>

      <p className="text-xs text-gray-400">
        Avance para carregar as tarefas concluídas no período selecionado.
      </p>
    </div>
  );
}
