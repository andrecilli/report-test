'use client';

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import type { ReportFormData, CUTask } from '@/lib/types.ts';

export const TOTAL_STEPS = 4;

function todayISO(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function daysAgoISO(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const initialFormData: ReportFormData = {
  workspaceId: '',
  spaceId: '',
  listId: '',
  dateStart: '',
  dateEnd: '',
  selectedTaskIds: [],
  projectName: '',
  sprintLabel: '',
  periodLabel: '',
  elaborationDate: '',
  pmName: '',
  contractManager: '',
  complexity: 'Normal',
  totalHours: '',
  team: ['PM'],
  taskEvidences: [],
  boardScreenshot: null,
  burndownScreenshot: null,
  storiesPlanned: 0,
  storiesDone: 0,
  iasStatus: '',
};

interface WizardContextValue {
  step: number;
  goNext: () => void;
  goBack: () => void;
  goToStep: (n: number) => void;

  formData: ReportFormData;
  updateForm: (patch: Partial<ReportFormData>) => void;

  // Tasks carregadas no Step 2 (inclui pais buscados).
  availableTasks: CUTask[];
  setAvailableTasks: (tasks: CUTask[]) => void;

  // Cache append-only de detalhes (descrição/anexos), nunca encolhe.
  // O payload é DERIVADO da seleção + este cache (ver lib/report.ts).
  detailsCache: Map<string, CUTask>;
  cacheDetails: (tasks: CUTask[]) => void;

  // Indica que o Step 3 ainda está buscando detalhes/baixando evidências.
  evidencesLoading: boolean;
  setEvidencesLoading: (v: boolean) => void;

  isStepValid: (n: number) => boolean;
}

const WizardContext = createContext<WizardContextValue | null>(null);

export function WizardProvider({ children }: { children: React.ReactNode }) {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState<ReportFormData>(initialFormData);
  const [availableTasks, setAvailableTasks] = useState<CUTask[]>([]);
  const [detailsCache, setDetailsCache] = useState<Map<string, CUTask>>(new Map());
  const [evidencesLoading, setEvidencesLoading] = useState(false);

  const cacheDetails = useCallback((tasks: CUTask[]) => {
    if (tasks.length === 0) return;
    setDetailsCache((prev) => {
      const next = new Map(prev);
      for (const t of tasks) next.set(t.id, t);
      return next;
    });
  }, []);

  // Datas-padrão definidas no cliente após a montagem: dependem de "agora" e
  // divergiriam entre SSR (UTC no Vercel) e cliente (fuso local), causando
  // hydration mismatch. Inicializar no efeito é o padrão correto aqui.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormData((prev) => ({
      ...prev,
      dateStart: prev.dateStart || daysAgoISO(31),
      dateEnd: prev.dateEnd || todayISO(),
      elaborationDate: prev.elaborationDate || todayISO(),
    }));
  }, []);

  const updateForm = useCallback((patch: Partial<ReportFormData>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
  }, []);

  const isStepValid = useCallback(
    (n: number): boolean => {
      const f = formData;
      switch (n) {
        case 1:
          return Boolean(f.workspaceId && f.spaceId && f.listId && f.dateStart && f.dateEnd);
        case 2:
          return f.selectedTaskIds.length > 0;
        case 3:
          return Boolean(
            f.projectName.trim() &&
              f.pmName.trim() &&
              f.contractManager.trim() &&
              f.boardScreenshot &&
              f.burndownScreenshot,
          );
        case 4:
          return true;
        default:
          return false;
      }
    },
    [formData],
  );

  const goToStep = useCallback((n: number) => {
    setStep(Math.min(TOTAL_STEPS, Math.max(1, n)));
  }, []);

  const goNext = useCallback(() => {
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  }, []);

  const goBack = useCallback(() => {
    setStep((s) => Math.max(1, s - 1));
  }, []);

  const value = useMemo<WizardContextValue>(
    () => ({
      step,
      goNext,
      goBack,
      goToStep,
      formData,
      updateForm,
      availableTasks,
      setAvailableTasks,
      detailsCache,
      cacheDetails,
      evidencesLoading,
      setEvidencesLoading,
      isStepValid,
    }),
    [
      step,
      goNext,
      goBack,
      goToStep,
      formData,
      updateForm,
      availableTasks,
      detailsCache,
      cacheDetails,
      evidencesLoading,
      isStepValid,
    ],
  );

  return <WizardContext.Provider value={value}>{children}</WizardContext.Provider>;
}

export function useWizard(): WizardContextValue {
  const ctx = useContext(WizardContext);
  if (!ctx) throw new Error('useWizard deve ser usado dentro de <WizardProvider>.');
  return ctx;
}
