import { getTaskDetail } from '@/lib/clickup.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/task-detail?taskId= → CUTask (completa, com anexos)
export async function GET(req: Request) {
  try {
    const taskId = new URL(req.url).searchParams.get('taskId');
    if (!taskId) return badRequest('Parâmetro "taskId" é obrigatório.');
    const task = await getTaskDetail(taskId);
    return Response.json(task);
  } catch (e) {
    return errorResponse(e);
  }
}
