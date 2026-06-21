'use client';

import { useEffect, useRef, useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGetTaskDetail, apiProxyImageAsDataUrl } from '@/lib/client-api.ts';
import type { Complexity, TeamMember } from '@/lib/types.ts';
import { buildReportTasks, mapPool } from '@/lib/report.ts';
import { parentIds } from '@/lib/hierarchy.ts';
import { TeamEditor } from '@/components/ui/TeamEditor.tsx';
import { EvidenceTaskCard } from '@/components/ui/EvidenceTaskCard.tsx';
import { ScreenshotUpload } from '@/components/ui/ScreenshotUpload.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'];
const FETCH_CONCURRENCY = 5;
const inputCls =
  'w-full rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none';
const labelCls = 'block text-sm font-medium text-just-dark mb-1';

export function Step3ReportData() {
  const {
    formData,
    updateForm,
    availableTasks,
    detailsCache,
    cacheDetails,
    evidencesLoading,
    setEvidencesLoading,
  } = useWizard();

  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  // Conjunto do relatório DERIVADO da seleção + cache (determinístico).
  const reportTasks = buildReportTasks(
    formData.selectedTaskIds,
    detailsCache,
    availableTasks,
  );
  const headerIds = parentIds(reportTasks);
  const leafTasks = reportTasks.filter((t) => !headerIds.has(t.id));

  function pruneEvidences(selectedIds: string[]) {
    const sel = new Set(selectedIds);
    const pruned = formData.taskEvidences.filter((e) => sel.has(e.taskId));
    if (pruned.length !== formData.taskEvidences.length) {
      updateForm({ taskEvidences: pruned });
    }
  }

  async function reconcile(selectedIds: string[]) {
    setEvidencesLoading(true);
    setError(null);
    try {
      const availMap = new Map(availableTasks.map((t) => [t.id, t]));

      // 1) Busca detalhes faltantes das folhas (concorrência limitada).
      const missing = selectedIds.filter((id) => !detailsCache.has(id));
      const fetched = await mapPool(missing, FETCH_CONCURRENCY, (id) =>
        apiGetTaskDetail(id).catch(() => null),
      );
      const fetchedMap = new Map(
        fetched.filter((t) => t != null).map((t) => [t.id, t]),
      );
      const fetchedOk = Array.from(fetchedMap.values());
      if (fetchedOk.length > 0) cacheDetails(fetchedOk);

      const lookup = (id: string) =>
        fetchedMap.get(id) ?? detailsCache.get(id) ?? availMap.get(id);

      // 2) Equipe auto-preenchida (se vazia) — pelas folhas.
      if (formData.team.length === 0) {
        const seen = new Set<string>();
        const team: TeamMember[] = [];
        for (const id of selectedIds) {
          for (const a of lookup(id)?.assignees ?? []) {
            const key = a.username.trim().toLowerCase();
            if (key && !seen.has(key)) {
              seen.add(key);
              team.push({ name: a.username, role: '' });
            }
          }
        }
        if (team.length > 0) updateForm({ team });
      }

      // 3) Evidências: baixa imagens das folhas sem entrada (concorrência limitada).
      const evMap = new Map(formData.taskEvidences.map((e) => [e.taskId, e]));
      const jobs: { taskId: string; url: string }[] = [];
      for (const id of selectedIds) {
        if (evMap.has(id)) continue;
        const imgs = (lookup(id)?.attachments ?? []).filter((a) =>
          IMG_EXT.includes((a.extension ?? '').toLowerCase()),
        );
        if (imgs.length === 0) {
          evMap.set(id, { taskId: id, images: [] });
        } else {
          for (const a of imgs) jobs.push({ taskId: id, url: a.url });
        }
      }

      setProgress({ done: 0, total: jobs.length });
      const byTask = new Map<string, string[]>();
      await mapPool(jobs, FETCH_CONCURRENCY, async (job) => {
        try {
          const dataUrl = await apiProxyImageAsDataUrl(job.url);
          const arr = byTask.get(job.taskId) ?? [];
          arr.push(dataUrl);
          byTask.set(job.taskId, arr);
        } catch {
          /* ignora imagem que falhar */
        } finally {
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        }
        return null;
      });
      for (const [taskId, images] of byTask) evMap.set(taskId, { taskId, images });

      // 4) Grava evidências apenas das folhas selecionadas.
      const sel = new Set(selectedIds);
      const finalEv = Array.from(evMap.values()).filter((e) => sel.has(e.taskId));
      updateForm({ taskEvidences: finalEv });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEvidencesLoading(false);
      runningRef.current = false;
    }
  }

  useEffect(() => {
    const selectedIds = formData.selectedTaskIds;
    const evIds = new Set(formData.taskEvidences.map((e) => e.taskId));
    const missingDetails = selectedIds.filter((id) => !detailsCache.has(id));
    const needsEvidence = selectedIds.filter((id) => !evIds.has(id));

    if (runningRef.current) return;
    if (missingDetails.length === 0 && needsEvidence.length === 0) {
      pruneEvidences(selectedIds);
      return;
    }
    runningRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loader assíncrono
    void reconcile(selectedIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.selectedTaskIds]);

  function imagesFor(taskId: string): string[] {
    return formData.taskEvidences.find((e) => e.taskId === taskId)?.images ?? [];
  }
  function setImagesFor(taskId: string, images: string[]) {
    const exists = formData.taskEvidences.some((e) => e.taskId === taskId);
    const next = exists
      ? formData.taskEvidences.map((e) => (e.taskId === taskId ? { ...e, images } : e))
      : [...formData.taskEvidences, { taskId, images }];
    updateForm({ taskEvidences: next });
  }

  if (evidencesLoading) {
    const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;
    return (
      <div className="space-y-4 py-8 text-center">
        <h2 className="text-lg font-semibold text-just-dark">Carregando evidências…</h2>
        <p className="text-sm text-gray-500">
          Buscando detalhes das tarefas e baixando imagens do ClickUp.
        </p>
        {progress.total > 0 ? (
          <div className="mx-auto max-w-md">
            <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-full bg-just-accent transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-1 text-xs text-gray-500">
              {progress.done} de {progress.total} imagens
            </p>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-just-dark">3. Dados do Relatório</h2>
        <p className="text-sm text-gray-500">Revise os dados, a equipe e as evidências.</p>
      </div>

      {error ? <Alert variant="error">{error}</Alert> : null}

      {/* Campos principais */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelCls}>Nome do projeto *</label>
          <input
            className={inputCls}
            value={formData.projectName}
            onChange={(e) => updateForm({ projectName: e.target.value })}
            placeholder="Ex.: Campanha CRM Sebrae"
          />
        </div>
        <div>
          <label className={labelCls}>Sprint / Fase</label>
          <input
            className={inputCls}
            value={formData.sprintLabel}
            onChange={(e) => updateForm({ sprintLabel: e.target.value })}
            placeholder="Ex.: Sprint 12 (opcional)"
          />
        </div>
        <div>
          <label className={labelCls}>Período da entrega</label>
          <input
            className={inputCls}
            value={formData.periodLabel}
            onChange={(e) => updateForm({ periodLabel: e.target.value })}
            placeholder="Ex.: 01/06 a 30/06/2026 (opcional)"
          />
        </div>
        <div>
          <label className={labelCls}>Data de elaboração</label>
          <input
            type="date"
            className={inputCls}
            value={formData.elaborationDate}
            onChange={(e) => updateForm({ elaborationDate: e.target.value })}
          />
        </div>
        <div>
          <label className={labelCls}>Complexidade</label>
          <select
            className={inputCls}
            value={formData.complexity}
            onChange={(e) => updateForm({ complexity: e.target.value as Complexity })}
          >
            <option value="Normal">Normal</option>
            <option value="Média">Média</option>
            <option value="Alta">Alta</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Gestor do Projeto (PM) *</label>
          <input
            className={inputCls}
            value={formData.pmName}
            onChange={(e) => updateForm({ pmName: e.target.value })}
          />
        </div>
        <div>
          <label className={labelCls}>Gestor do Contrato — Sebrae *</label>
          <input
            className={inputCls}
            value={formData.contractManager}
            onChange={(e) => updateForm({ contractManager: e.target.value })}
          />
        </div>
        <div>
          <label className={labelCls}>Total de horas</label>
          <input
            className={inputCls}
            value={formData.totalHours}
            onChange={(e) => updateForm({ totalHours: e.target.value })}
            placeholder="Ex.: 120 (opcional)"
          />
        </div>
      </div>

      {/* Equipe */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-just-dark">Equipe atuante</h3>
        <TeamEditor team={formData.team} onChange={(team) => updateForm({ team })} />
      </div>

      {/* Evidências por tarefa (apenas folhas; pais são cabeçalhos) */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-just-dark">Evidências por tarefa</h3>
        <div className="space-y-3">
          {leafTasks.map((t) => (
            <EvidenceTaskCard
              key={t.id}
              taskName={t.name}
              images={imagesFor(t.id)}
              onChange={(images) => setImagesFor(t.id, images)}
            />
          ))}
        </div>
      </div>

      {/* Screenshots obrigatórios */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <ScreenshotUpload
          label="Screenshot do Board ClickUp"
          value={formData.boardScreenshot}
          onChange={(v) => updateForm({ boardScreenshot: v })}
          required
        />
        <ScreenshotUpload
          label="Screenshot do Gráfico de Burndown"
          value={formData.burndownScreenshot}
          onChange={(v) => updateForm({ burndownScreenshot: v })}
          required
        />
      </div>
    </div>
  );
}
