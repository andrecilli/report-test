import { getWorkspaces } from '@/lib/clickup.ts';
import { errorResponse } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/workspaces → { workspaces: CUWorkspace[] }
export async function GET() {
  try {
    const workspaces = await getWorkspaces();
    return Response.json({ workspaces });
  } catch (e) {
    return errorResponse(e);
  }
}
