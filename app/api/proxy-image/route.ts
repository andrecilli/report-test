import { fetchAttachmentBinary } from '@/lib/clickup.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/proxy-image?url= → binário da imagem (resolve CORS server-side).
// Só aceita URLs do domínio clickup-attachments.com (validado em lib/clickup).
export async function GET(req: Request) {
  try {
    const url = new URL(req.url).searchParams.get('url');
    if (!url) return badRequest('Parâmetro "url" é obrigatório.');

    const { buffer, contentType } = await fetchAttachmentBinary(url);

    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
