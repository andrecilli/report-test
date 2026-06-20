import { getSpaces } from '@/lib/clickup.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/spaces?workspaceId= → { spaces: CUSpace[] }
export async function GET(req: Request) {
  try {
    const workspaceId = new URL(req.url).searchParams.get('workspaceId');
    if (!workspaceId) return badRequest('Parâmetro "workspaceId" é obrigatório.');
    const spaces = await getSpaces(workspaceId);
    return Response.json({ spaces });
  } catch (e) {
    return errorResponse(e);
  }
}
