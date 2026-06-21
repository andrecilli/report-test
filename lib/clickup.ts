// ───────────────────────────────────────────────────────────
// Camada de comunicação com a API ClickUp (v2).
// USO EXCLUSIVAMENTE SERVER-SIDE — lê CLICKUP_API_KEY de process.env.
// Nunca importar este módulo em componentes de cliente.
// ───────────────────────────────────────────────────────────
import type {
  CUWorkspace,
  CUSpace,
  CUList,
  CUTask,
  CUAssignee,
  CUTag,
  CUAttachment,
} from './types.ts';

const BASE_URL = 'https://api.clickup.com/api/v2';
const ALLOWED_ATTACHMENT_HOST = 'clickup-attachments.com';
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_429_RETRIES = 3;
const PAGE_SIZE = 100; // a API retorna no máximo 100 tasks por página

/** Erro tipado para falhas vindas da API ClickUp. */
export class ClickUpError extends Error {
  status: number;
  body?: string;

  constructor(message: string, status: number, body?: string) {
    super(message);
    this.name = 'ClickUpError';
    this.status = status;
    this.body = body;
  }
}

function getApiKey(): string {
  const key = process.env.CLICKUP_API_KEY;
  if (!key || key === 'pk_XXXXXXXXXX') {
    throw new ClickUpError(
      'CLICKUP_API_KEY não configurada no ambiente (.env.local).',
      500,
    );
  }
  return key;
}

/**
 * Wrapper central de fetch para a API ClickUp.
 * - Injeta o header Authorization
 * - Aplica timeout via AbortController
 * - Trata erros HTTP lançando ClickUpError
 * - Faz retry com backoff em 429 (respeitando Retry-After quando presente)
 */
async function clickupFetch<T>(
  path: string,
  init: RequestInit = {},
  attempt = 0,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        Authorization: getApiKey(),
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch (err) {
    clearTimeout(timeout);
    const msg =
      err instanceof Error && err.name === 'AbortError'
        ? `Timeout ao chamar ClickUp: ${path}`
        : `Falha de rede ao chamar ClickUp: ${path}`;
    throw new ClickUpError(msg, 503);
  } finally {
    clearTimeout(timeout);
  }

  // Rate limit — tenta novamente com backoff.
  if (res.status === 429 && attempt < MAX_429_RETRIES) {
    const retryAfter = Number(res.headers.get('Retry-After'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : 1000 * (attempt + 1);
    await new Promise((r) => setTimeout(r, waitMs));
    return clickupFetch<T>(path, init, attempt + 1);
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new ClickUpError(
      `ClickUp respondeu ${res.status} em ${path}`,
      res.status,
      body,
    );
  }

  return res.json() as Promise<T>;
}

// ───────────────────────────────────────────────────────────
// Mapeadores: respostas cruas do ClickUp → tipos do app
// ───────────────────────────────────────────────────────────
type Raw = Record<string, unknown>;

function mapAssignee(a: Raw): CUAssignee {
  return {
    id: Number(a.id),
    username: String(a.username ?? ''),
    email: String(a.email ?? ''),
    profilePicture: (a.profilePicture as string) ?? undefined,
  };
}

function mapTag(t: Raw): CUTag {
  return {
    name: String(t.name ?? ''),
    tag_bg: (t.tag_bg as string) ?? undefined,
    tag_fg: (t.tag_fg as string) ?? undefined,
  };
}

function mapAttachment(a: Raw): CUAttachment {
  return {
    id: String(a.id ?? ''),
    title: String(a.title ?? ''),
    extension: String(a.extension ?? ''),
    url: String(a.url ?? ''),
    thumbnail_small: (a.thumbnail_small as string) ?? undefined,
    thumbnail_large: (a.thumbnail_large as string) ?? undefined,
  };
}

function mapTask(t: Raw): CUTask {
  const status = (t.status as Raw) ?? {};
  return {
    id: String(t.id ?? ''),
    name: String(t.name ?? ''),
    description: (t.description as string) ?? (t.text_content as string) ?? '',
    status: {
      status: String(status.status ?? ''),
      color: String(status.color ?? ''),
    },
    assignees: Array.isArray(t.assignees)
      ? (t.assignees as Raw[]).map(mapAssignee)
      : [],
    tags: Array.isArray(t.tags) ? (t.tags as Raw[]).map(mapTag) : [],
    time_spent: typeof t.time_spent === 'number' ? t.time_spent : 0,
    date_done: (t.date_done as string) ?? undefined,
    attachments: Array.isArray(t.attachments)
      ? (t.attachments as Raw[]).map(mapAttachment)
      : undefined,
    parent: (t.parent as string) ?? null,
    topLevelParent: (t.top_level_parent as string) ?? null,
  };
}

// ───────────────────────────────────────────────────────────
// Funções públicas
// ───────────────────────────────────────────────────────────

/** GET /team → workspaces (times) acessíveis pela API Key. */
export async function getWorkspaces(): Promise<CUWorkspace[]> {
  const data = await clickupFetch<{ teams?: Raw[] }>('/team');
  return (data.teams ?? []).map((t) => ({
    id: String(t.id),
    name: String(t.name ?? ''),
  }));
}

/** GET /team/{workspaceId}/space?archived=false */
export async function getSpaces(workspaceId: string): Promise<CUSpace[]> {
  const data = await clickupFetch<{ spaces?: Raw[] }>(
    `/team/${encodeURIComponent(workspaceId)}/space?archived=false`,
  );
  return (data.spaces ?? []).map((s) => ({
    id: String(s.id),
    name: String(s.name ?? ''),
  }));
}

/**
 * GET listas de um space: listas soltas + listas dentro de pastas.
 * As pastas (/folder) já retornam suas listas embutidas, então usamos esse
 * dado para evitar N+1 chamadas; caso uma pasta não traga `lists`, fazemos o
 * fallback chamando /folder/{folderId}/list.
 */
export async function getLists(spaceId: string): Promise<CUList[]> {
  const sid = encodeURIComponent(spaceId);

  const [directRes, foldersRes] = await Promise.all([
    clickupFetch<{ lists?: Raw[] }>(`/space/${sid}/list?archived=false`),
    clickupFetch<{ folders?: Raw[] }>(`/space/${sid}/folder?archived=false`),
  ]);

  const directLists: CUList[] = (directRes.lists ?? []).map((l) => ({
    id: String(l.id),
    name: String(l.name ?? ''),
  }));

  const folders = foldersRes.folders ?? [];
  const folderLists: CUList[] = [];

  for (const folder of folders) {
    const folderName = String(folder.name ?? '');
    let lists = (folder.lists as Raw[]) ?? null;

    if (!Array.isArray(lists)) {
      const fr = await clickupFetch<{ lists?: Raw[] }>(
        `/folder/${encodeURIComponent(String(folder.id))}/list?archived=false`,
      );
      lists = fr.lists ?? [];
    }

    for (const l of lists) {
      folderLists.push({
        id: String(l.id),
        name: String(l.name ?? ''),
        folderName,
      });
    }
  }

  return [...directLists, ...folderLists];
}

/**
 * GET tarefas de uma lista, com paginação completa.
 * Aplica filtro por data de conclusão quando dateStart/dateEnd (ms) são dados.
 * Se o filtro por data retornar 0 tarefas, refaz a busca SEM filtro de data.
 */
export async function getTasks(
  listId: string,
  dateStartMs?: number,
  dateEndMs?: number,
): Promise<CUTask[]> {
  const withDates = await fetchAllTaskPages(listId, dateStartMs, dateEndMs);
  if (withDates.length > 0) return withDates;

  // Fallback: nenhuma tarefa no período → mostra todas.
  const hadDateFilter =
    Number.isFinite(dateStartMs) || Number.isFinite(dateEndMs);
  if (hadDateFilter) {
    return fetchAllTaskPages(listId, undefined, undefined);
  }
  return withDates;
}

async function fetchAllTaskPages(
  listId: string,
  dateStartMs?: number,
  dateEndMs?: number,
): Promise<CUTask[]> {
  const lid = encodeURIComponent(listId);
  const all: CUTask[] = [];
  let page = 0;

  while (true) {
    const params = new URLSearchParams({
      include_closed: 'true',
      subtasks: 'true',
      page: String(page),
    });
    if (Number.isFinite(dateStartMs)) {
      params.set('date_done_gt', String(Math.floor(dateStartMs as number)));
    }
    if (Number.isFinite(dateEndMs)) {
      params.set('date_done_lt', String(Math.floor(dateEndMs as number)));
    }

    const data = await clickupFetch<{ tasks?: Raw[] }>(
      `/list/${lid}/task?${params.toString()}`,
    );
    const tasks = data.tasks ?? [];
    all.push(...tasks.map(mapTask));

    if (tasks.length < PAGE_SIZE) break; // última página
    page += 1;
  }

  return all;
}

/** GET /task/{taskId}?include_subtasks=true → task completa com anexos. */
export async function getTaskDetail(taskId: string): Promise<CUTask> {
  const data = await clickupFetch<Raw>(
    `/task/${encodeURIComponent(taskId)}?include_subtasks=true`,
  );
  return mapTask(data);
}

/**
 * Baixa o binário de um anexo do ClickUp (server-side, sem CORS).
 * Valida que a URL pertence ao domínio clickup-attachments.com para evitar
 * que esta função vire um proxy aberto.
 */
export async function fetchAttachmentBinary(
  url: string,
): Promise<{ buffer: Buffer; contentType: string }> {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new ClickUpError('URL de anexo inválida.', 400);
  }

  const host = parsed.hostname.toLowerCase();
  const allowed =
    host === ALLOWED_ATTACHMENT_HOST ||
    host.endsWith(`.${ALLOWED_ATTACHMENT_HOST}`);
  if (parsed.protocol !== 'https:' || !allowed) {
    throw new ClickUpError(
      `URL de anexo não permitida (domínio deve ser ${ALLOWED_ATTACHMENT_HOST}).`,
      400,
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
  let res: Response;
  try {
    // URLs de anexo já vêm pré-assinadas: não enviar Authorization.
    res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } catch {
    clearTimeout(timeout);
    throw new ClickUpError('Falha ao baixar anexo do ClickUp.', 503);
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    throw new ClickUpError(
      `Anexo respondeu ${res.status}.`,
      res.status,
    );
  }

  const arrayBuf = await res.arrayBuffer();
  const contentType =
    res.headers.get('content-type') ?? 'application/octet-stream';
  return { buffer: Buffer.from(arrayBuf), contentType };
}
