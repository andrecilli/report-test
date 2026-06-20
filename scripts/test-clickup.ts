/**
 * Script de teste de INTEGRAÇÃO da camada ClickUp (lib/clickup.ts).
 * Faz chamadas reais à API — requer CLICKUP_API_KEY válida.
 *
 * Como rodar (PowerShell ou bash):
 *   node --env-file=.env.local scripts/test-clickup.ts
 *
 * O script percorre a cadeia workspace → space → list → tasks → task-detail
 * e valida: folderName em listas de pasta, fallback sem data, paginação e
 * a validação de domínio do proxy de anexos.
 */
import {
  getWorkspaces,
  getSpaces,
  getLists,
  getTasks,
  getTaskDetail,
  fetchAttachmentBinary,
  ClickUpError,
} from '../lib/clickup.ts';
import { msToHHMMSS } from '../lib/utils.ts';

function header(t: string) {
  console.log(`\n${'─'.repeat(60)}\n▶ ${t}\n${'─'.repeat(60)}`);
}

async function main() {
  header('1) getWorkspaces');
  const workspaces = await getWorkspaces();
  console.log(`✔ ${workspaces.length} workspace(s)`);
  workspaces.slice(0, 5).forEach((w) => console.log(`   - ${w.id}  ${w.name}`));
  if (workspaces.length === 0) throw new Error('Nenhum workspace retornado.');

  const ws = workspaces[0];
  header(`2) getSpaces (workspace: ${ws.name})`);
  const spaces = await getSpaces(ws.id);
  console.log(`✔ ${spaces.length} space(s)`);
  spaces.slice(0, 5).forEach((s) => console.log(`   - ${s.id}  ${s.name}`));
  if (spaces.length === 0) throw new Error('Nenhum space retornado.');

  const sp = spaces[0];
  header(`3) getLists (space: ${sp.name})`);
  const lists = await getLists(sp.id);
  const comPasta = lists.filter((l) => l.folderName);
  console.log(`✔ ${lists.length} lista(s) — ${comPasta.length} dentro de pasta`);
  lists.slice(0, 8).forEach((l) =>
    console.log(`   - ${l.id}  ${l.name}${l.folderName ? `  [pasta: ${l.folderName}]` : ''}`),
  );
  if (comPasta.length > 0) {
    console.log('✔ folderName preenchido corretamente para listas em pasta');
  } else {
    console.log('ℹ nenhuma lista em pasta neste space (não foi possível validar folderName aqui)');
  }
  if (lists.length === 0) throw new Error('Nenhuma lista retornada.');

  const list = lists[0];
  header(`4) getTasks (lista: ${list.name}) — período amplo`);
  const umAnoMs = 365 * 24 * 60 * 60 * 1000;
  const agora = Date.now();
  const tasks = await getTasks(list.id, agora - umAnoMs, agora);
  console.log(`✔ ${tasks.length} task(s) (com fallback automático se 0 no período)`);
  tasks.slice(0, 5).forEach((t) =>
    console.log(
      `   - ${t.id}  ${t.name.slice(0, 40)}  | ${t.assignees.length} resp. | ${msToHHMMSS(t.time_spent ?? 0)} | tag: ${t.tags[0]?.name ?? '—'}`,
    ),
  );
  if (tasks.length >= 100) {
    console.log('✔ lista com ≥100 tasks — paginação exercitada');
  }
  if (tasks.length === 0) {
    console.log('ℹ lista sem tarefas — pulei task-detail e anexos');
    await testarProxyDominio();
    console.log('\n✅ Integração concluída (sem tasks para detalhar).');
    return;
  }

  const task = tasks[0];
  header(`5) getTaskDetail (task: ${task.name.slice(0, 40)})`);
  const detail = await getTaskDetail(task.id);
  const anexos = detail.attachments ?? [];
  console.log(`✔ descrição: ${detail.description ? `${detail.description.length} chars` : '(vazia)'}`);
  console.log(`✔ time_spent: ${msToHHMMSS(detail.time_spent ?? 0)}`);
  console.log(`✔ ${anexos.length} anexo(s)`);
  anexos.slice(0, 5).forEach((a) => console.log(`   - ${a.title} (.${a.extension})`));

  header('6) fetchAttachmentBinary');
  const imagem = anexos.find((a) =>
    ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(a.extension.toLowerCase()),
  );
  if (imagem) {
    const { buffer, contentType } = await fetchAttachmentBinary(imagem.url);
    console.log(`✔ baixado "${imagem.title}": ${buffer.length} bytes, ${contentType}`);
  } else {
    console.log('ℹ nenhuma imagem nos anexos desta task para baixar');
  }

  await testarProxyDominio();

  console.log('\n✅ Integração da camada ClickUp concluída com sucesso.');
}

async function testarProxyDominio() {
  header('7) Validação de segurança do proxy de anexos');
  try {
    await fetchAttachmentBinary('https://evil.com/x.png');
    console.error('✖ FALHA: deveria ter rejeitado domínio externo!');
    process.exitCode = 1;
  } catch (e) {
    if (e instanceof ClickUpError && e.status === 400) {
      console.log('✔ domínio externo corretamente rejeitado (400)');
    } else {
      throw e;
    }
  }
}

main().catch((err) => {
  console.error('\n✖ ERRO na integração:');
  if (err instanceof ClickUpError) {
    console.error(`   ClickUpError ${err.status}: ${err.message}`);
    if (err.body) console.error(`   body: ${err.body.slice(0, 300)}`);
  } else {
    console.error(err);
  }
  process.exitCode = 1;
});
