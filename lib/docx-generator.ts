import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  ImageRun,
  Table,
  TableRow,
  TableCell,
  Footer,
  PageBreak,
  HeadingLevel,
  AlignmentType,
  WidthType,
  ShadingType,
} from 'docx';
import type {
  GenerateReportPayload,
  CUTask,
  TeamMember,
  ReportFormData,
} from './types.ts';
import { SEBRAE_FIXED, FOOTER_LINE_1, FOOTER_LINE_2, BRAND } from './constants.ts';
import {
  msToHHMMSS,
  formatDateBR,
  dateByExtenso,
  tsToDateBR,
  calcIPA,
} from './utils.ts';
import { buildForest, flattenForest, parentIds } from './hierarchy.ts';

// ───────────────────────────────────────────────────────────
// Constantes de layout
// ───────────────────────────────────────────────────────────
const GRAY = '808080';
const WHITE = 'FFFFFF';
const TABLE_COLS = [1800, 4500, 1600, 1126]; // DXA — total 9026
const IMG_MAX_W = 580; // px
const IMG_MAX_H = 760; // px

// ───────────────────────────────────────────────────────────
// Imagens: parsing de data URL + detecção de dimensões
// ───────────────────────────────────────────────────────────
type DocxImageType = 'png' | 'jpg' | 'gif' | 'bmp';

function parseImage(
  src: string,
): { type: DocxImageType; data: Buffer } | null {
  if (!src) return null;
  let mime = 'png';
  let b64 = src;
  const m = /^data:image\/([a-z0-9.+-]+);base64,(.*)$/i.exec(src.trim());
  if (m) {
    mime = m[1].toLowerCase();
    b64 = m[2];
  }
  let type: DocxImageType;
  switch (mime) {
    case 'jpeg':
    case 'jpg':
      type = 'jpg';
      break;
    case 'gif':
      type = 'gif';
      break;
    case 'bmp':
      type = 'bmp';
      break;
    case 'png':
      type = 'png';
      break;
    default:
      // Formato não suportado pela lib docx (ex.: webp) → ignora a imagem.
      return null;
  }
  try {
    const data = Buffer.from(b64, 'base64');
    if (data.length === 0) return null;
    return { type, data };
  } catch {
    return null;
  }
}

/** Lê dimensões intrínsecas (px) de PNG/JPEG; null se não conseguir. */
function intrinsicSize(
  buf: Buffer,
  type: DocxImageType,
): { w: number; h: number } | null {
  try {
    if (type === 'png' && buf.length >= 24) {
      // IHDR: width em offset 16, height em 20 (big-endian)
      return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    }
    if (type === 'jpg') {
      let off = 2;
      while (off + 9 < buf.length) {
        if (buf[off] !== 0xff) {
          off++;
          continue;
        }
        const marker = buf[off + 1];
        // SOF0..SOF15 (exceto DHT/DAC/RSTn) carregam as dimensões
        if (
          marker >= 0xc0 &&
          marker <= 0xcf &&
          marker !== 0xc4 &&
          marker !== 0xc8 &&
          marker !== 0xcc
        ) {
          const h = buf.readUInt16BE(off + 5);
          const w = buf.readUInt16BE(off + 7);
          return { w, h };
        }
        const len = buf.readUInt16BE(off + 2);
        off += 2 + len;
      }
    }
  } catch {
    /* ignora */
  }
  return null;
}

/** Calcula dimensões de exibição mantendo proporção, dentro dos limites. */
function displaySize(buf: Buffer, type: DocxImageType): { width: number; height: number } {
  const intr = intrinsicSize(buf, type);
  if (!intr || intr.w <= 0 || intr.h <= 0) {
    return { width: IMG_MAX_W, height: Math.round(IMG_MAX_W * 0.62) };
  }
  let { w, h } = intr;
  if (w > IMG_MAX_W) {
    h = Math.round((h * IMG_MAX_W) / w);
    w = IMG_MAX_W;
  }
  if (h > IMG_MAX_H) {
    w = Math.round((w * IMG_MAX_H) / h);
    h = IMG_MAX_H;
  }
  return { width: w, height: h };
}

function imageParagraph(src: string): Paragraph | null {
  const parsed = parseImage(src);
  if (!parsed) return null;
  const { width, height } = displaySize(parsed.data, parsed.type);
  return new Paragraph({
    spacing: { before: 120, after: 120 },
    children: [
      new ImageRun({
        type: parsed.type,
        data: new Uint8Array(parsed.data),
        transformation: { width, height },
      }),
    ],
  });
}

// ───────────────────────────────────────────────────────────
// Helpers de parágrafo
// ───────────────────────────────────────────────────────────
function labelValue(label: string, value: string): Paragraph {
  return new Paragraph({
    spacing: { after: 80 },
    children: [
      new TextRun({ text: `${label} `, bold: true }),
      new TextRun({ text: value }),
    ],
  });
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 240, after: 160 },
    pageBreakBefore: true,
    children: [new TextRun({ text, bold: true, color: BRAND.dark })],
  });
}

function pageBreak(): Paragraph {
  return new Paragraph({ children: [new PageBreak()] });
}

function getRole(team: TeamMember[], username: string): string {
  const u = username.trim().toLowerCase();
  const found = team.find((m) => m.name.trim().toLowerCase() === u);
  return found?.role ?? 'Responsável';
}

// ───────────────────────────────────────────────────────────
// Seções
// ───────────────────────────────────────────────────────────
function buildCover(fd: ReportFormData): Paragraph[] {
  const out: Paragraph[] = [
    new Paragraph({ spacing: { before: 2400 } }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: [
        new TextRun({ text: SEBRAE_FIXED.clienteNome, color: GRAY, size: 28 }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 200 },
      children: [
        new TextRun({
          text: `Relatório de evidência – ${fd.projectName || ''}`.trim(),
          bold: true,
          size: 48,
          color: BRAND.dark,
        }),
      ],
    }),
  ];
  if (fd.sprintLabel) {
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [new TextRun({ text: fd.sprintLabel, size: 28 })],
      }),
    );
  }
  if (fd.periodLabel) {
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [new TextRun({ text: fd.periodLabel, size: 24, color: GRAY })],
      }),
    );
  }
  out.push(
    new Paragraph({ spacing: { before: 2400 } }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: 'JUST A LITTLE DATA', bold: true, color: BRAND.dark })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: SEBRAE_FIXED.site, color: GRAY })],
    }),
  );
  return out;
}

function buildIndex(fd: ReportFormData): Paragraph[] {
  const itens = [
    'I / Informações de contrato',
    'II / Equipe atuante',
    `III / Plano de Trabalho - ${fd.projectName || ''}`.trim(),
    'IV / Descrição das tarefas executadas',
    'V / Relatórios e indicadores',
    'SOBRE A JUST',
  ];
  return [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      pageBreakBefore: true,
      spacing: { after: 160 },
      children: [new TextRun({ text: 'Índice', bold: true, color: BRAND.dark })],
    }),
    ...itens.map(
      (t) =>
        new Paragraph({
          spacing: { after: 80 },
          bullet: { level: 0 },
          children: [new TextRun({ text: t })],
        }),
    ),
  ];
}

function buildContractInfo(fd: ReportFormData): Paragraph[] {
  return [
    sectionHeading('I / Informações de contrato'),
    labelValue('Data da elaboração:', formatDateBR(fd.elaborationDate)),
    labelValue('Fornecedor:', SEBRAE_FIXED.fornecedor),
    labelValue('Representante da contratada:', SEBRAE_FIXED.representante),
    labelValue(
      'Gestor do contrato:',
      `${fd.contractManager}  —  Fiscal do contrato: ${SEBRAE_FIXED.fiscal}`,
    ),
    labelValue('Gestor do Projeto pela contratada:', fd.pmName),
    labelValue('Modalidade da compra:', SEBRAE_FIXED.modalidade),
    labelValue(
      'Número Contrato:',
      `${SEBRAE_FIXED.numContrato}  —  Data da vigência: ${SEBRAE_FIXED.vigencia}`,
    ),
    labelValue('Complexidade:', fd.complexity),
    new Paragraph({
      spacing: { before: 160, after: 80 },
      children: [new TextRun({ text: 'Objeto do contrato:', bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: SEBRAE_FIXED.objetoContrato })],
    }),
  ];
}

function buildTeam(fd: ReportFormData): Paragraph[] {
  const out: Paragraph[] = [sectionHeading('II / Equipe atuante')];
  if (fd.team.length === 0) {
    out.push(new Paragraph({ children: [new TextRun({ text: '—' })] }));
  }
  for (const m of fd.team) {
    out.push(
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: `${m.role}: `, bold: true }),
          new TextRun({ text: m.name }),
        ],
      }),
    );
  }
  return out;
}

function headerCell(text: string, width: number): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    shading: { fill: BRAND.dark, type: ShadingType.CLEAR, color: 'auto' },
    margins: { top: 60, bottom: 60, left: 80, right: 80 },
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold: true, color: WHITE, size: 18 })],
      }),
    ],
  });
}

function bodyCell(
  runs: TextRun[],
  width: number,
  align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT,
  indentLeft = 0,
): TableCell {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    margins: { top: 50, bottom: 50, left: 80, right: 80 },
    children: [
      new Paragraph({
        alignment: align,
        indent: indentLeft > 0 ? { left: indentLeft } : undefined,
        children: runs,
      }),
    ],
  });
}

function buildWorkPlan(fd: ReportFormData, tasks: CUTask[]): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [
    sectionHeading(`III / Plano de Trabalho - ${fd.projectName || ''}`.trim()),
  ];

  if (fd.totalHours) {
    out.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: `${fd.totalHours} Horas`, bold: true, size: 26 })],
      }),
    );
  }

  out.push(
    new Paragraph({
      spacing: { after: 100 },
      children: [new TextRun({ text: 'Estórias:', bold: true })],
    }),
  );

  const header = new TableRow({
    tableHeader: true,
    children: [
      headerCell('ID Task', TABLE_COLS[0]),
      headerCell('Descrição', TABLE_COLS[1]),
      headerCell('Data Finalização', TABLE_COLS[2]),
      headerCell('HS Executadas', TABLE_COLS[3]),
    ],
  });

  // Linhas seguindo a hierarquia: pais viram cabeçalho (sem horas), folhas com horas.
  const flat = flattenForest(buildForest(tasks));
  const rows = flat.map(({ task, depth, hasChildren }) => {
    const indent = depth * 200; // DXA
    if (hasChildren) {
      // Cabeçalho de grupo: nome em negrito, sem ID/data/horas.
      return new TableRow({
        children: [
          bodyCell([], TABLE_COLS[0]),
          bodyCell(
            [new TextRun({ text: task.name, bold: true, color: BRAND.dark })],
            TABLE_COLS[1],
            AlignmentType.LEFT,
            indent,
          ),
          bodyCell([], TABLE_COLS[2]),
          bodyCell([], TABLE_COLS[3]),
        ],
      });
    }
    return new TableRow({
      children: [
        bodyCell(
          [new TextRun({ text: task.id, font: 'Courier New', size: 16 })],
          TABLE_COLS[0],
        ),
        bodyCell([new TextRun({ text: task.name })], TABLE_COLS[1], AlignmentType.LEFT, indent),
        bodyCell(
          [new TextRun({ text: tsToDateBR(task.date_done) || '—' })],
          TABLE_COLS[2],
          AlignmentType.CENTER,
        ),
        bodyCell(
          [new TextRun({ text: msToHHMMSS(task.time_spent ?? 0) })],
          TABLE_COLS[3],
          AlignmentType.CENTER,
        ),
      ],
    });
  });

  out.push(
    new Table({
      width: { size: TABLE_COLS.reduce((a, b) => a + b, 0), type: WidthType.DXA },
      columnWidths: TABLE_COLS,
      rows: [header, ...rows],
    }),
  );

  return out;
}

function buildTaskDescriptions(
  fd: ReportFormData,
  tasks: CUTask[],
): Paragraph[] {
  const out: Paragraph[] = [
    sectionHeading('IV / Descrição das tarefas executadas'),
  ];

  const evidenceByTask = new Map<string, string[]>();
  for (const ev of fd.taskEvidences) {
    evidenceByTask.set(ev.taskId, ev.images);
  }

  // Apenas folhas (itens de trabalho); pais são só cabeçalhos na tabela.
  const headerIds = parentIds(tasks);
  const leaves = tasks.filter((t) => !headerIds.has(t.id));

  leaves.forEach((task, idx) => {
    if (idx > 0) out.push(pageBreak());

    out.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 160, after: 100 },
        children: [
          new TextRun({ text: `${idx + 1}. ${task.name}`, bold: true, color: BRAND.dark }),
        ],
      }),
    );

    const assignee = task.assignees[0];
    if (assignee) {
      const role = getRole(fd.team, assignee.username);
      out.push(
        new Paragraph({
          spacing: { after: 80 },
          children: [
            new TextRun({ text: 'Responsável: ', bold: true }),
            new TextRun({ text: `${role}: ${assignee.username}` }),
          ],
        }),
      );
    }

    out.push(
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: 'Descrição:', bold: true })],
      }),
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 120 },
        children: [
          new TextRun({
            text:
              task.description && task.description.trim()
                ? task.description.trim()
                : 'Conforme evidências em anexo.',
          }),
        ],
      }),
    );

    const images = evidenceByTask.get(task.id) ?? [];
    for (const img of images) {
      const p = imageParagraph(img);
      if (p) out.push(p);
    }
  });

  return out;
}

function buildIndicators(fd: ReportFormData): Paragraph[] {
  const out: Paragraph[] = [sectionHeading('V / Relatórios e indicadores')];

  // Board ClickUp
  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 160, after: 100 },
      children: [new TextRun({ text: 'Board ClickUp', bold: true, color: BRAND.dark })],
    }),
  );
  if (fd.boardScreenshot) {
    const p = imageParagraph(fd.boardScreenshot);
    if (p) out.push(p);
  }

  // IPA
  const ipa = calcIPA(fd.storiesPlanned, fd.storiesDone);
  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 100 },
      children: [
        new TextRun({
          text: 'Indicador de Produtividade Ágil (IPA)',
          bold: true,
          color: BRAND.dark,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: 'Fórmula do indicador:', bold: true })],
    }),
    new Paragraph({
      spacing: { after: 100 },
      children: [new TextRun({ text: `IPA Total = 100 * soma (Pr / Pp) = ${ipa}%` })],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: 'Planejado VS Realizado:', bold: true })],
    }),
    new Paragraph({
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: `${fd.storiesPlanned} estórias planejadas / ${fd.storiesDone} estórias realizadas`,
        }),
      ],
    }),
  );

  // Burndown
  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 100 },
      children: [new TextRun({ text: 'Gráfico de Burndown', bold: true, color: BRAND.dark })],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 120 },
      children: [
        new TextRun({
          text:
            'O gráfico de burndown apresenta a evolução da entrega ao longo da sprint. ' +
            'A linha azul representa o trabalho restante planejado (ideal) e a linha vermelha ' +
            'representa o trabalho restante real, permitindo comparar o ritmo de execução com o planejamento.',
        }),
      ],
    }),
  );
  if (fd.burndownScreenshot) {
    const p = imageParagraph(fd.burndownScreenshot);
    if (p) out.push(p);
  }

  // IAS
  out.push(
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: 100 },
      children: [
        new TextRun({
          text: 'Aceitação da Sprint/Entrega (IAS)',
          bold: true,
          color: BRAND.dark,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 60 },
      children: [new TextRun({ text: 'Fórmula do indicador:', bold: true })],
    }),
    new Paragraph({
      spacing: { after: 100 },
      children: [new TextRun({ text: 'Qi (1) + Qp (1) /3) x 100 = 100%' })],
    }),
  );
  if (fd.iasStatus) {
    out.push(
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        children: [new TextRun({ text: fd.iasStatus })],
      }),
    );
  }

  return out;
}

function buildAboutJust(fd: ReportFormData): Paragraph[] {
  const dataExtenso = dateByExtenso(fd.elaborationDate);
  return [
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.RIGHT,
      spacing: { after: 240 },
      children: [new TextRun({ text: dataExtenso, color: GRAY })],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      spacing: { after: 160 },
      children: [new TextRun({ text: 'SOBRE A JUST', bold: true, color: BRAND.dark })],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      children: [new TextRun({ text: SEBRAE_FIXED.sobreJust })],
    }),
  ];
}

function buildFooter(): Footer {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: FOOTER_LINE_1, size: 14, color: GRAY })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: FOOTER_LINE_2, size: 14, color: GRAY })],
      }),
    ],
  });
}

// ───────────────────────────────────────────────────────────
// Entrada principal
// ───────────────────────────────────────────────────────────
export async function generateReportDocx(
  payload: GenerateReportPayload,
): Promise<Buffer> {
  const { formData: fd, tasks } = payload;

  const doc = new Document({
    creator: 'JUST A LITTLE DATA',
    title: `Relatório de evidência – ${fd.projectName}`,
    sections: [
      {
        properties: {
          page: {
            size: { width: 11906, height: 16838 }, // A4
            margin: { top: 1200, right: 1200, bottom: 1200, left: 1200 },
          },
        },
        footers: { default: buildFooter() },
        children: [
          ...buildCover(fd),
          ...buildIndex(fd),
          ...buildContractInfo(fd),
          ...buildTeam(fd),
          ...buildWorkPlan(fd, tasks),
          ...buildTaskDescriptions(fd, tasks),
          ...buildIndicators(fd),
          ...buildAboutJust(fd),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
