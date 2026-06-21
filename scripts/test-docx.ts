/**
 * Gera um .docx de teste com dados MOCK para revisão visual.
 * Não requer ClickUp nem rede.
 *
 * Rodar:
 *   node scripts/test-docx.ts
 * Saída: output-test.docx na raiz do projeto.
 */
import { writeFileSync } from 'node:fs';
import zlib from 'node:zlib';
import { generateReportDocx } from '../lib/docx-generator.ts';
import type { GenerateReportPayload, CUTask } from '../lib/types.ts';

// ── Gerador de PNG sólido (para imagens reais com dimensões detectáveis) ──
const crcTable = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makePNG(w: number, h: number, rgb: [number, number, number]): string {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 3);
    raw[row] = 0; // filtro none
    for (let x = 0; x < w; x++) {
      const o = row + 1 + x * 3;
      raw[o] = rgb[0];
      raw[o + 1] = rgb[1];
      raw[o + 2] = rgb[2];
    }
  }
  const idat = zlib.deflateSync(raw);
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
    return Buffer.concat([len, t, data, crc]);
  };
  const png = Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

const imgWide = makePNG(900, 500, [70, 90, 160]); // testa downscale (>580)
const imgSmall = makePNG(400, 300, [200, 80, 90]);
const imgBoard = makePNG(1000, 450, [30, 30, 46]);
const imgBurndown = makePNG(800, 480, [230, 57, 70]);

// ── Mock de tasks ──
const mkTask = (over: Partial<CUTask>): CUTask => ({
  id: 'TASK',
  name: 'Tarefa',
  description: '',
  status: { status: 'pronto', color: '#008844' },
  assignees: [],
  tags: [],
  time_spent: 0,
  date_done: undefined,
  ...over,
});

const tasks: CUTask[] = [
  // Tarefa-pai (cabeçalho, sem horas no relatório)
  mkTask({
    id: 'PARENT1',
    name: 'Novo Observatório',
    description: '',
    assignees: [{ id: 9, username: 'PMO Just', email: 'pmo@just.bi' }],
    tags: [{ name: 'faturado' }],
    time_spent: 99999000, // deve ser IGNORADO no relatório (pai = cabeçalho)
    date_done: String(Date.UTC(2026, 3, 24)),
  }),
  mkTask({
    id: '86a1pym1c',
    parent: 'PARENT1',
    name: 'Desenvolvimento do HTML do disparo',
    description:
      'Implementação completa do template HTML responsivo do disparo de e-mail, incluindo testes de renderização nos principais clientes (Gmail, Outlook, Apple Mail) e ajustes de acessibilidade.',
    assignees: [
      { id: 1, username: 'Helena Oliveira', email: 'helena@just.bi' },
    ],
    tags: [{ name: 'refinado' }],
    time_spent: 6117000, // 01:41:57
    date_done: String(Date.UTC(2026, 5, 17)),
  }),
  mkTask({
    id: '86a1qtvrv',
    parent: 'PARENT1',
    name: 'Revisão das peças gráficas',
    description: '', // vazia → "Conforme evidências em anexo."
    assignees: [{ id: 2, username: 'João Silva', email: 'joao@just.bi' }],
    tags: [{ name: 'refinado' }],
    time_spent: 0, // 00:00:00
    date_done: String(Date.UTC(2026, 5, 18)),
  }),
  mkTask({
    id: '86a1qu7ue',
    parent: 'PARENT1',
    name: 'Implementação do disparo automático',
    description: 'Configuração da automação de disparo no provedor de e-mail marketing.',
    assignees: [{ id: 1, username: 'Helena Oliveira', email: 'helena@just.bi' }],
    tags: [{ name: 'refinado' }],
    time_spent: 600000, // 00:10:00
    date_done: String(Date.UTC(2026, 5, 19)),
  }),
];

const payload: GenerateReportPayload = {
  tasks,
  formData: {
    workspaceId: '3094246',
    spaceId: '3190768',
    listId: '156986471',
    dateStart: '2026-06-01',
    dateEnd: '2026-06-30',
    selectedTaskIds: tasks.map((t) => t.id),
    projectName: 'Campanha CRM Sebrae',
    sprintLabel: 'Sprint 12',
    periodLabel: '01/06 a 30/06/2026',
    elaborationDate: '2026-06-20',
    pmName: 'André Tironi',
    contractManager: 'Carlos Mendes',
    complexity: 'Média',
    totalHours: '120',
    team: [
      { name: 'Helena Oliveira', role: 'Desenvolvedora' },
      { name: 'João Silva', role: 'Designer' },
    ],
    taskEvidences: [
      { taskId: '86a1pym1c', images: [imgWide, imgSmall] },
      { taskId: '86a1qtvrv', images: [imgSmall] },
      // 86a1qu7ue sem imagens → testa task sem evidências
    ],
    boardScreenshot: imgBoard,
    burndownScreenshot: imgBurndown,
    storiesPlanned: 10,
    storiesDone: 8,
    iasStatus:
      'A entrega foi aceita integralmente pelo cliente, sem ressalvas, atendendo a todos os critérios de aceitação definidos no início da sprint.',
  },
};

const buf = await generateReportDocx(payload);
writeFileSync('output-test.docx', buf);
console.log(`✅ output-test.docx gerado (${buf.length} bytes)`);
console.log('   Abra o arquivo no Word/LibreOffice e confira as 8 seções.');
