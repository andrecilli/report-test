// ───────────────────────────────────────────────────────────
// Entidades do ClickUp (API v2)
// ───────────────────────────────────────────────────────────
export interface CUWorkspace {
  id: string;
  name: string;
}

export interface CUSpace {
  id: string;
  name: string;
}

export interface CUList {
  id: string;
  name: string;
  folderName?: string;
}

export interface CUAssignee {
  id: number;
  username: string;
  email: string;
  profilePicture?: string;
}

export interface CUTag {
  name: string;
  tag_bg?: string;
  tag_fg?: string;
}

export interface CUAttachment {
  id: string;
  title: string;
  extension: string;
  url: string;
  thumbnail_small?: string;
  thumbnail_large?: string;
}

export interface CUTask {
  id: string;
  name: string;
  description?: string;
  status: { status: string; color: string };
  assignees: CUAssignee[];
  tags: CUTag[];
  time_spent?: number; // milissegundos
  date_done?: string; // timestamp ms em string
  attachments?: CUAttachment[];
  parent?: string | null; // id da tarefa-pai direta (null = topo)
  topLevelParent?: string | null; // id da raiz da árvore
}

// ───────────────────────────────────────────────────────────
// Estado do formulário do relatório
// ───────────────────────────────────────────────────────────
export type Complexity = 'Normal' | 'Média' | 'Alta';

export interface TeamMember {
  name: string;
  role: string;
}

export interface TaskEvidence {
  taskId: string;
  images: string[]; // data URLs base64, montadas no cliente
}

export interface ReportFormData {
  // Step 1
  workspaceId: string;
  spaceId: string;
  listId: string;
  dateStart: string; // YYYY-MM-DD
  dateEnd: string; // YYYY-MM-DD

  // Step 2
  selectedTaskIds: string[];

  // Step 3
  projectName: string;
  sprintLabel: string; // ex.: "Sprint 2" ou "Fase 1 - Arquitetura"
  periodLabel: string; // ex.: "09/04 a 24/04/2026"
  elaborationDate: string; // YYYY-MM-DD
  pmName: string;
  contractManager: string;
  complexity: Complexity;
  totalHours: string;
  team: TeamMember[];
  taskEvidences: TaskEvidence[]; // imagens por task (base64)
  boardScreenshot: string | null; // base64
  burndownScreenshot: string | null; // base64

  // Step 4
  storiesPlanned: number;
  storiesDone: number;
  iasStatus: string;
}

// ───────────────────────────────────────────────────────────
// Payload enviado ao POST /api/generate-report
// ───────────────────────────────────────────────────────────
export interface GenerateReportPayload {
  tasks: CUTask[]; // objetos completos das tasks, com descrição
  formData: ReportFormData;
}
