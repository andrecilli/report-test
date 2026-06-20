// Helpers puros (sem dependência de runtime/IO) — fáceis de testar isoladamente.

/**
 * Converte uma duração em milissegundos para o formato "HH:MM:SS".
 * Horas não são limitadas a 24 (ex.: 90000s → "25:00:00").
 */
export function msToHHMMSS(ms: number): string {
  const safe = Number.isFinite(ms) && ms > 0 ? ms : 0;
  const totalSec = Math.floor(safe / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * Formata uma data "YYYY-MM-DD" para "dd/mm/yyyy".
 * Trabalha sobre a string (sem objeto Date) para evitar deslocamento de fuso.
 * Retorna string vazia se a entrada for inválida.
 */
export function formatDateBR(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate?.trim() ?? '');
  if (!m) return '';
  const [, y, mo, d] = m;
  return `${d}/${mo}/${y}`;
}

const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

/**
 * Formata "YYYY-MM-DD" por extenso em pt-BR (ex.: "17 de Junho de 2026").
 * Retorna string vazia se a entrada for inválida.
 */
export function dateByExtenso(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate?.trim() ?? '');
  if (!m) return '';
  const [, y, mo, d] = m;
  const monthIdx = Number(mo) - 1;
  if (monthIdx < 0 || monthIdx > 11) return '';
  return `${Number(d)} de ${MESES_PT[monthIdx]} de ${y}`;
}

/**
 * Converte "YYYY-MM-DD" em timestamp ms (UTC), de forma determinística
 * independentemente do fuso do servidor.
 * @param endOfDay quando true, retorna o fim do dia (23:59:59.999) — útil
 *   para filtros de "data final" inclusivos.
 * Retorna NaN se a entrada for inválida.
 */
export function dateToTimestamp(isoDate: string, endOfDay = false): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate?.trim() ?? '');
  if (!m) return NaN;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const base = Date.UTC(y, mo - 1, d);
  return endOfDay ? base + (24 * 60 * 60 * 1000 - 1) : base;
}

/**
 * Extrai a extensão (minúscula, sem ponto) de um nome de arquivo ou URL.
 * Ignora query string / hash. Retorna "" quando não houver extensão.
 */
export function extrairExtensao(nameOrUrl: string): string {
  if (!nameOrUrl) return '';
  // remove query e hash
  const clean = nameOrUrl.split(/[?#]/)[0];
  // último segmento de caminho
  const last = clean.split(/[/\\]/).pop() ?? '';
  const dot = last.lastIndexOf('.');
  if (dot <= 0 || dot === last.length - 1) return '';
  return last.slice(dot + 1).toLowerCase();
}

/**
 * Formata um timestamp em ms (number ou string, como vem do ClickUp em
 * `date_done`) para "dd/mm/yyyy" em UTC (determinístico).
 * Retorna string vazia se a entrada for inválida/ausente.
 */
export function tsToDateBR(ts: string | number | undefined | null): string {
  if (ts === undefined || ts === null || ts === '') return '';
  const n = typeof ts === 'number' ? ts : Number(ts);
  if (!Number.isFinite(n)) return '';
  const d = new Date(n);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Calcula o IPA (Indicador de Produtividade Ágil) em pontos percentuais,
 * arredondado ao inteiro. IPA = 100 * (realizadas / planejadas).
 * Retorna 0 quando o planejado é 0 (evita divisão por zero).
 */
export function calcIPA(planned: number, done: number): number {
  if (!planned || planned <= 0) return 0;
  return Math.round((done / planned) * 100);
}
