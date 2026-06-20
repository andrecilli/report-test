import { generateReportDocx } from '@/lib/docx-generator.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';
import type { GenerateReportPayload } from '@/lib/types.ts';

export const dynamic = 'force-dynamic';
// A geração pode ser pesada com muitas imagens — eleva o limite no Vercel.
export const maxDuration = 60;

// POST /api/generate-report → arquivo .docx para download.
export async function POST(req: Request) {
  try {
    let payload: GenerateReportPayload;
    try {
      payload = (await req.json()) as GenerateReportPayload;
    } catch {
      return badRequest('Corpo da requisição inválido (JSON esperado).');
    }

    // Validação básica do payload.
    if (!payload || typeof payload !== 'object') {
      return badRequest('Payload ausente.');
    }
    if (!Array.isArray(payload.tasks)) {
      return badRequest('Campo "tasks" ausente ou inválido.');
    }
    if (!payload.formData || typeof payload.formData !== 'object') {
      return badRequest('Campo "formData" ausente ou inválido.');
    }

    const buffer = await generateReportDocx(payload);

    const projectName = payload.formData.projectName?.trim() || 'Relatório';
    // Sanitiza o nome do arquivo (remove caracteres inválidos em filenames).
    const safeName = projectName.replace(/[\\/:*?"<>|]/g, '-');
    const filename = `SEBRAE - Relatório de evidência - ${safeName}.docx`;
    // ASCII fallback + versão UTF-8 (RFC 5987) para acentos.
    const asciiName = filename.replace(/[^\x20-\x7E]/g, '_');

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(
          filename,
        )}`,
        'Content-Length': String(buffer.length),
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
