'use client';

import { useEffect, useRef, useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGetTaskDetail, apiProxyImageAsDataUrl } from '@/lib/client-api.ts';
import type { CUTask, Complexity, TeamMember } from '@/lib/types.ts';
import { TeamEditor } from '@/components/ui/TeamEditor.tsx';
import { EvidenceTaskCard } from '@/components/ui/EvidenceTaskCard.tsx';
import { ScreenshotUpload } from '@/components/ui/ScreenshotUpload.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'];
const inputCls =
  'w-full rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none';
const labelCls = 'block text-sm font-medium text-just-dark mb-1';

export function Step3ReportData() {
  const {
    formData,
    updateForm,
    detailedTasks,
    setDetailedTasks,
  } = useWizard();

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  function reconcilePruneOnly(selectedIds: string[]) {
    const sel = new Set(selectedIds);
    const prunedDetails = detailedTasks.filter((t) => sel.has(t.id));
    if (prunedDetails.length !== detailedTasks.length) {
      setDetailedTasks(prunedDetails);
    }
    const prunedEv = formData.taskEvidences.filter((e) => sel.has(e.taskId));
    if (prunedEv.length !== formData.taskEvidences.length) {
      updateForm({ taskEvidences: prunedEv });
    }
  }

  async function reconcile(selectedIds: string[], haveDetails: Map<string, CUTask>) {
    setLoading(true);
    setError(null);
    try {
      // 1) Detalhes faltantes em paralelo.
      const missing = selectedIds.filter((id) => !haveDetails.has(id));
      const fetched = await Promise.all(
        missing.map((id) => apiGetTaskDetail(id).catch(() => null)),
      );
      const fetchedMap = new Map(
        fetched.filter((t): t is CUTask => Boolean(t)).map((t) => [t.id, t]),
      );

      const details: CUTask[] = [];
      for (const id of selectedIds) {
        const t = haveDetails.get(id) ?? fetchedMap.get(id);
        if (t) details.push(t);
      }
      setDetailedTasks(details);

      // 2) Equipe auto-preenchida (se ainda vazia).
      if (formData.team.length === 0) {
        const seen = new Set<string>();
        const team: TeamMember[] = [];
        for (const t of details) {
          for (const a of t.assignees) {
            const key = a.username.trim().toLowerCase();
            if (key && !seen.has(key)) {
              seen.add(key);
              team.push({ name: a.username, role: '' });
            }
          }
        }
        if (team.length > 0) updateForm({ team });
      }

      // 3) Evidências: baixa imagens das tasks que ainda não têm entrada.
      const evMap = new Map(formData.taskEvidences.map((e) => [e.taskId, e]));
      const jobs: { taskId: string; url: string }[] = [];
      for (const t of details) {
        if (evMap.has(t.id)) continue;
        const imgs = (t.attachments ?? []).filter((a) =>
          IMG_EXT.includes((a.extension ?? '').toLowerCase()),
        );
        if (imgs.length === 0) {
          evMap.set(t.id, { taskId: t.id, images: [] });
        } else {
          for (const a of imgs) jobs.push({ taskId: t.id, url: a.url });
        }
      }

      setProgress({ done: 0, total: jobs.length });
      const byTask = new Map<string, string[]>();
      await Promise.all(
        jobs.map(async (job) => {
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
        }),
      );
      for (const [taskId, images] of byTask) evMap.set(taskId, { taskId, images });

      // 4) Poda desmarcados e grava.
      const sel = new Set(selectedIds);
      const finalEv = Array.from(evMap.values()).filter((e) => sel.has(e.taskId));
      updateForm({ taskEvidences: finalEv });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
      runningRef.current = false;
    }
  }

  useEffect(() => {
    const selectedIds = formData.selectedTaskIds;
    const haveDetails = new Map(detailedTasks.map((t) => [t.id, t]));
    const evIds = new Set(formData.taskEvidences.map((e) => e.taskId));

    const missingDetails = selectedIds.filter((id) => !haveDetails.has(id));
    const needsEvidence = selectedIds.filter((id) => !evIds.has(id));

    if (runningRef.current) return;
    if (missingDetails.length === 0 && needsEvidence.length === 0) {
      reconcilePruneOnly(selectedIds);
      return;
    }

    runningRef.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loader assíncrono
    void reconcile(selectedIds, haveDetails);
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

  if (loading) {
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

      {/* Evidências por tarefa */}
      <div>
        <h3 className="mb-2 text-sm font-semibold text-just-dark">Evidências por tarefa</h3>
        <div className="space-y-3">
          {detailedTasks.map((t) => (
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
