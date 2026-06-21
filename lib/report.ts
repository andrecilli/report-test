// Helpers para montar, de forma DETERMINÍSTICA, o conjunto de tarefas do relatório
// a partir da seleção atual — evitando depender de um snapshot mutável.
import type { CUTask } from './types.ts';

/**
 * Monta as tarefas do payload a partir da seleção (folhas) + ancestrais (cabeçalhos).
 * Resolve cada id pelo cache de detalhes; se ausente, cai no availableTasks.
 * Nenhuma tarefa selecionada é descartada por falta de detalhe.
 *
 * @param selectedIds ids das folhas selecionadas
 * @param cache       Map id → CUTask com detalhes completos (descrição/anexos)
 * @param availableTasks lista carregada no Step 2 (inclui pais buscados)
 */
export function buildReportTasks(
  selectedIds: string[],
  cache: Map<string, CUTask>,
  availableTasks: CUTask[],
): CUTask[] {
  const availMap = new Map(availableTasks.map((t) => [t.id, t]));
  const get = (id: string): CUTask | undefined => cache.get(id) ?? availMap.get(id);
  const selSet = new Set(selectedIds);

  // Sobe a cadeia de pais de cada folha selecionada.
  const ancestors = new Set<string>();
  for (const id of selectedIds) {
    let pid = get(id)?.parent ?? null;
    while (pid && !ancestors.has(pid) && (cache.has(pid) || availMap.has(pid))) {
      ancestors.add(pid);
      pid = get(pid)?.parent ?? null;
    }
  }

  const out: CUTask[] = [];
  const seen = new Set<string>();
  // Cabeçalhos (pais) primeiro — exceto se também forem folhas selecionadas.
  for (const id of ancestors) {
    if (selSet.has(id)) continue;
    const t = get(id);
    if (t && !seen.has(id)) {
      out.push(t);
      seen.add(id);
    }
  }
  // Folhas selecionadas.
  for (const id of selectedIds) {
    const t = get(id);
    if (t && !seen.has(id)) {
      out.push(t);
      seen.add(id);
    }
  }
  return out;
}

/**
 * Executa `fn` sobre `items` com no máximo `limit` execuções simultâneas.
 * Preserva a ordem dos resultados. Útil para evitar rate limit (429).
 */
export async function mapPool<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const n = Math.max(1, Math.min(limit, items.length));
  async function worker() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await fn(items[idx], idx);
    }
  }
  await Promise.all(Array.from({ length: n }, () => worker()));
  return results;
}
