import { getLists } from '@/lib/clickup.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/lists?spaceId= → { lists: CUList[] }
export async function GET(req: Request) {
  try {
    const spaceId = new URL(req.url).searchParams.get('spaceId');
    if (!spaceId) return badRequest('Parâmetro "spaceId" é obrigatório.');
    const lists = await getLists(spaceId);
    return Response.json({ lists });
  } catch (e) {
    return errorResponse(e);
  }
}
