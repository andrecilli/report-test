'use client';

import { useState } from 'react';
import { useWizard } from './WizardContext.tsx';
import { apiGenerateReport, downloadBlob } from '@/lib/client-api.ts';
import { calcIPA } from '@/lib/utils.ts';
import { buildReportTasks } from '@/lib/report.ts';
import { parentIds } from '@/lib/hierarchy.ts';
import { Spinner } from '@/components/ui/Spinner.tsx';
import { Alert } from '@/components/ui/Alert.tsx';

const inputCls =
  'w-full rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none';
const labelCls = 'block text-sm font-medium text-just-dark mb-1';

export function Step4Metrics() {
  const {
    formData,
    updateForm,
    availableTasks,
    detailsCache,
    evidencesLoading,
  } = useWizard();
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const ipa = calcIPA(formData.storiesPlanned, formData.storiesDone);

  // Payload DERIVADO da seleção atual (não de um snapshot mutável).
  const reportTasks = buildReportTasks(
    formData.selectedTaskIds,
    detailsCache,
    availableTasks,
  );
  const headerIds = parentIds(reportTasks);
  const leafCount = reportTasks.filter((t) => !headerIds.has(t.id)).length;

  async function handleGenerate() {
    setGenerating(true);
    setError(null);
    setSuccess(null);
    try {
      const { blob, filename } = await apiGenerateReport({
        tasks: reportTasks,
        formData,
      });
      downloadBlob(blob, filename);
      setSuccess(`Relatório gerado: ${filename}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-just-dark">4. Métricas e Gerar</h2>
        <p className="text-sm text-gray-500">
          Informe os indicadores e gere o relatório .docx.
        </p>
      </div>

      {/* IPA */}
      <section className="rounded-card border border-just-border p-4">
        <h3 className="mb-3 text-sm font-semibold text-just-dark">
          Indicador de Produtividade Ágil (IPA)
        </h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Estórias planejadas</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={formData.storiesPlanned}
              onChange={(e) =>
                updateForm({ storiesPlanned: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
          <div>
            <label className={labelCls}>Estórias realizadas</label>
            <input
              type="number"
              min={0}
              className={inputCls}
              value={formData.storiesDone}
              onChange={(e) =>
                updateForm({ storiesDone: Math.max(0, Number(e.target.value) || 0) })
              }
            />
          </div>
        </div>
        <div className="mt-3 rounded-md bg-gray-50 p-3 text-sm">
          <p className="font-mono text-just-dark">
            IPA Total = 100 * soma (Pr / Pp) = <strong>{ipa}%</strong>
          </p>
          <p className="mt-1 text-gray-600">
            {formData.storiesPlanned} estórias planejadas / {formData.storiesDone} estórias
            realizadas
          </p>
        </div>
      </section>

      {/* IAS */}
      <section className="rounded-card border border-just-border p-4">
        <h3 className="mb-3 text-sm font-semibold text-just-dark">
          Aceitação da Sprint/Entrega (IAS)
        </h3>
        <label className={labelCls}>Status de aceitação</label>
        <textarea
          className={`${inputCls} min-h-24`}
          value={formData.iasStatus}
          onChange={(e) => updateForm({ iasStatus: e.target.value })}
          placeholder="Ex.: A entrega foi aceita integralmente pelo cliente, sem ressalvas…"
        />
      </section>

      {/* Resumo + geração */}
      <section className="rounded-card border border-just-border p-4">
        <p className="mb-3 text-sm text-gray-600">
          <strong>{leafCount}</strong> tarefa(s) ·{' '}
          <strong>{formData.team.length}</strong> papel(éis) na equipe ·{' '}
          {formData.boardScreenshot ? '✓ board' : '✗ board'} ·{' '}
          {formData.burndownScreenshot ? '✓ burndown' : '✗ burndown'}
        </p>

        {error ? (
          <Alert variant="error" className="mb-3">
            {error}
          </Alert>
        ) : null}
        {success ? (
          <Alert variant="success" className="mb-3">
            {success}
          </Alert>
        ) : null}
        {evidencesLoading ? (
          <Alert variant="info" className="mb-3">
            Ainda carregando evidências do ClickUp — aguarde para gerar.
          </Alert>
        ) : null}

        <button
          type="button"
          onClick={handleGenerate}
          disabled={generating || evidencesLoading}
          className="flex items-center gap-2 rounded-md bg-just-accent px-6 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {generating ? <Spinner size={16} /> : null}
          {generating ? 'Gerando…' : 'Gerar Relatório .docx'}
        </button>
      </section>
    </div>
  );
}
