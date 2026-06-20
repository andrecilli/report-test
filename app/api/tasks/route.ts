import { getTasks } from '@/lib/clickup.ts';
import { dateToTimestamp } from '@/lib/utils.ts';
import { errorResponse, badRequest } from '@/lib/http.ts';

export const dynamic = 'force-dynamic';

// GET /api/tasks?listId=&dateStart=&dateEnd= → { tasks: CUTask[] }
// dateStart/dateEnd em YYYY-MM-DD (opcionais). dateEnd é inclusivo (fim do dia).
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const listId = params.get('listId');
    if (!listId) return badRequest('Parâmetro "listId" é obrigatório.');

    const dateStart = params.get('dateStart');
    const dateEnd = params.get('dateEnd');

    const startMs = dateStart ? dateToTimestamp(dateStart) : undefined;
    const endMs = dateEnd ? dateToTimestamp(dateEnd, true) : undefined;

    const tasks = await getTasks(
      listId,
      Number.isNaN(startMs) ? undefined : startMs,
      Number.isNaN(endMs) ? undefined : endMs,
    );
    return Response.json({ tasks });
  } catch (e) {
    return errorResponse(e);
  }
}
