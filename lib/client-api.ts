// Wrappers de chamadas às API Routes (uso no cliente).
import type {
  CUWorkspace,
  CUSpace,
  CUList,
  CUTask,
  GenerateReportPayload,
} from './types.ts';

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* corpo não-JSON */
  }
  if (!res.ok) {
    const msg =
      (data as { error?: string } | null)?.error ?? `Erro ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export function apiGetWorkspaces(): Promise<CUWorkspace[]> {
  return getJSON<{ workspaces: CUWorkspace[] }>('/api/workspaces').then(
    (d) => d.workspaces,
  );
}

export function apiGetSpaces(workspaceId: string): Promise<CUSpace[]> {
  return getJSON<{ spaces: CUSpace[] }>(
    `/api/spaces?workspaceId=${encodeURIComponent(workspaceId)}`,
  ).then((d) => d.spaces);
}

export function apiGetLists(spaceId: string): Promise<CUList[]> {
  return getJSON<{ lists: CUList[] }>(
    `/api/lists?spaceId=${encodeURIComponent(spaceId)}`,
  ).then((d) => d.lists);
}

export function apiGetTasks(
  listId: string,
  dateStart?: string,
  dateEnd?: string,
): Promise<CUTask[]> {
  const params = new URLSearchParams({ listId });
  if (dateStart) params.set('dateStart', dateStart);
  if (dateEnd) params.set('dateEnd', dateEnd);
  return getJSON<{ tasks: CUTask[] }>(`/api/tasks?${params.toString()}`).then(
    (d) => d.tasks,
  );
}

export function apiGetTaskDetail(taskId: string): Promise<CUTask> {
  return getJSON<CUTask>(`/api/task-detail?taskId=${encodeURIComponent(taskId)}`);
}

/** Gera o relatório .docx; devolve o blob e o nome de arquivo do header. */
export async function apiGenerateReport(
  payload: GenerateReportPayload,
): Promise<{ blob: Blob; filename: string }> {
  const res = await fetch('/api/generate-report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let msg = `Erro ${res.status}`;
    try {
      msg = (await res.json()).error ?? msg;
    } catch {
      /* corpo não-JSON */
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') ?? '';
  let filename = 'relatorio.docx';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const plain = /filename="([^"]+)"/i.exec(cd);
  if (star) filename = decodeURIComponent(star[1]);
  else if (plain) filename = plain[1];
  return { blob, filename };
}

/** Dispara o download de um blob no navegador. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Baixa um anexo via proxy e devolve como data URL base64. */
export async function apiProxyImageAsDataUrl(url: string): Promise<string> {
  const res = await fetch(`/api/proxy-image?url=${encodeURIComponent(url)}`);
  if (!res.ok) throw new Error(`Falha ao baixar imagem (${res.status})`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler imagem.'));
    reader.readAsDataURL(blob);
  });
}
