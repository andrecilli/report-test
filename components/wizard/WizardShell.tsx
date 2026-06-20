'use client';

import { useWizard, TOTAL_STEPS } from './WizardContext.tsx';
import { Step1Board } from './Step1Board.tsx';
import { Step2Tasks } from './Step2Tasks.tsx';
import { Step3ReportData } from './Step3ReportData.tsx';
import { Step4Metrics } from './Step4Metrics.tsx';

const STEP_LABELS = ['Board', 'Tarefas', 'Dados', 'Métricas'];

export function WizardShell() {
  const { step, goNext, goBack, goToStep, isStepValid } = useWizard();

  const canAdvance = isStepValid(step);

  return (
    <div className="min-h-full bg-gray-50">
      {/* Top bar */}
      <header className="border-b-[3px] border-just-accent bg-just-dark">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
          <div>
            <h1 className="text-lg font-bold text-white">Gerador de Relatório de Evidências</h1>
            <p className="text-xs text-white/60">Projeto Sebrae - SC · JUST A LITTLE DATA</p>
          </div>
        </div>
      </header>

      {/* Progress */}
      <div className="mx-auto max-w-4xl px-6 pt-6">
        <ol className="flex items-center">
          {STEP_LABELS.map((label, i) => {
            const n = i + 1;
            const active = n === step;
            const done = n < step;
            const reachable = n <= step || isStepValid(n - 1);
            return (
              <li key={label} className="flex flex-1 items-center last:flex-none">
                <button
                  type="button"
                  onClick={() => reachable && goToStep(n)}
                  disabled={!reachable}
                  className={[
                    'flex items-center gap-2 rounded-full px-2 py-1 text-sm',
                    reachable ? 'cursor-pointer' : 'cursor-not-allowed',
                  ].join(' ')}
                >
                  <span
                    className={[
                      'flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold',
                      active
                        ? 'bg-just-accent text-white'
                        : done
                          ? 'bg-just-dark text-white'
                          : 'bg-gray-200 text-gray-500',
                    ].join(' ')}
                  >
                    {done ? '✓' : n}
                  </span>
                  <span
                    className={
                      active ? 'font-semibold text-just-dark' : 'text-gray-500'
                    }
                  >
                    {label}
                  </span>
                </button>
                {n < TOTAL_STEPS ? (
                  <span
                    className={[
                      'mx-2 h-0.5 flex-1',
                      n < step ? 'bg-just-dark' : 'bg-gray-200',
                    ].join(' ')}
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {/* Conteúdo do step */}
      <main className="mx-auto max-w-4xl px-6 py-6">
        <div className="rounded-card border border-just-border bg-white p-6">
          {step === 1 && <Step1Board />}
          {step === 2 && <Step2Tasks />}
          {step === 3 && <Step3ReportData />}
          {step === 4 && <Step4Metrics />}
        </div>

        {/* Navegação */}
        <div className="mt-6 flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
            disabled={step === 1}
            className="rounded-md border border-just-border px-4 py-2 text-sm font-medium text-just-dark disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Anterior
          </button>

          {step < TOTAL_STEPS ? (
            <button
              type="button"
              onClick={goNext}
              disabled={!canAdvance}
              className="rounded-md bg-just-dark px-5 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Próximo →
            </button>
          ) : (
            <span className="text-sm text-gray-400">
              Use o botão de gerar no passo atual.
            </span>
          )}
        </div>
      </main>
    </div>
  );
}
