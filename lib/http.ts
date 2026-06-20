import { ClickUpError } from './clickup.ts';

/**
 * Converte um erro em uma Response JSON padronizada `{ error: string }`.
 * - ClickUpError → preserva o status e a mensagem (seguras, sem credenciais).
 * - Demais erros → 500 com mensagem genérica (o detalhe vai só para o log).
 */
export function errorResponse(e: unknown): Response {
  if (e instanceof ClickUpError) {
    return Response.json({ error: e.message }, { status: e.status });
  }
  console.error('[API] erro não tratado:', e);
  return Response.json(
    { error: 'Erro interno ao processar a requisição.' },
    { status: 500 },
  );
}

/** Response JSON de erro de validação (parâmetro obrigatório ausente, etc.). */
export function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400 });
}
