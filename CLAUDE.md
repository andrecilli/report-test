# Gerador de Relatório de Evidências — Sebrae
## Plano de trabalho para Claude Code

---

## Contexto do projeto

A empresa **JUST A LITTLE DATA** presta serviços ao **Sebrae/SC** e mensalmente os PMs precisam gerar relatórios de evidências por projeto (sprint ou fase), compilando tarefas concluídas, horas executadas e screenshots de evidências do ClickUp.

O fluxo atual é manual: o PM abre task por task no ClickUp, baixa os anexos e monta o documento. Esta aplicação automatiza esse processo.

---

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Framework | Next.js 14+ (App Router) |
| Linguagem | TypeScript |
| Estilização | Tailwind CSS |
| Geração de .docx | `docx` npm package (server-side) |
| Hosting | Vercel (free tier) |
| API fonte | ClickUp API v2 |

---

## Variáveis de ambiente

```env
# .env.local
CLICKUP_API_KEY=pk_XXXXXXXXXX
```

A API Key fica **somente no servidor** — nunca exposta ao frontend. Todos os requests ao ClickUp passam pelas API Routes do Next.js.

---

## Estrutura de pastas

```
/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                        # Redireciona para /gerador
│   ├── gerador/
│   │   └── page.tsx                    # Wizard principal (4 steps)
│   └── api/
│       ├── workspaces/
│       │   └── route.ts                # GET /api/workspaces
│       ├── spaces/
│       │   └── route.ts                # GET /api/spaces?workspaceId=
│       ├── lists/
│       │   └── route.ts                # GET /api/lists?spaceId=
│       ├── tasks/
│       │   └── route.ts                # GET /api/tasks?listId=&dateStart=&dateEnd=
│       ├── task-detail/
│       │   └── route.ts                # GET /api/task-detail?taskId=
│       ├── proxy-image/
│       │   └── route.ts                # GET /api/proxy-image?url= (resolve CORS)
│       └── generate-report/
│           └── route.ts                # POST /api/generate-report → retorna .docx
├── components/
│   ├── wizard/
│   │   ├── WizardShell.tsx             # Container com steps e progress bar
│   │   ├── Step1Board.tsx              # Seleção workspace/space/lista + período
│   │   ├── Step2Tasks.tsx              # Seleção de tarefas
│   │   ├── Step3ReportData.tsx         # Dados do relatório + evidências + screenshots
│   │   └── Step4Metrics.tsx            # IPA, IAS e botão gerar
│   └── ui/
│       ├── Spinner.tsx
│       ├── Alert.tsx
│       ├── TeamEditor.tsx              # Componente de edição de equipe
│       ├── EvidenceTaskCard.tsx        # Card de evidências por task
│       └── ScreenshotUpload.tsx        # Upload de screenshot (board/burndown)
├── lib/
│   ├── clickup.ts                      # Funções de chamada à API ClickUp (server-side)
│   ├── docx-generator.ts               # Geração completa do .docx
│   ├── constants.ts                    # Dados fixos do contrato Sebrae
│   └── types.ts                        # TypeScript interfaces
├── .env.local
├── .env.example
├── next.config.ts
└── tailwind.config.ts
```

---

## Constantes fixas do contrato Sebrae

Arquivo: `lib/constants.ts`

Estes valores são **fixos para todos os relatórios** do contrato Sebrae e não devem ser editáveis pelo PM:

```typescript
export const SEBRAE_FIXED = {
  clienteNome: 'Projeto Sebrae - SC',
  fornecedor: 'JUST A LITTLE DATA ESTRATEGIA, COLETA E PROCESSAMENTO DE DADOS LTDA.',
  representante: 'Denys Fehr',
  fiscal: 'Frank Urban',
  numContrato: '000870/23',
  vigencia: '12/10/2026',
  modalidade: 'Dados e Tecnologia',
  cnpj: '30.964.575/0001-95',
  endereco: 'Rua Iguatemi, 236 - Itaim Bibi, CEP: 01451-010, SP - BRASIL',
  site: 'www.just.bi',
  objetoContrato: `O objeto da presente licitação é a Contratação de empresa especializada para a prestação de serviços vinculados ao Portal do Sebrae SC visando a ampliação dos serviços (a) LOTE 1: projeto, desenvolvimento, validação e manutenção evolutiva, bem como sustentação em nuvem, de uma arquitetura de sistemas informação do PORTAL e plataformas vinculadas a ele; (b) LOTE 2: produção e curadoria de conteúdo vinculado ao PORTAL; e, (c) LOTE 3: operação da central integrada de atendimento online vinculado ao PORTAL que permita ao cliente externo experimentar uma jornada integrada e fluida para uso ou consumo dos produtos e serviços via plataformas digitais do SEBRAE/SC.`,
  sobreJust: `A Just a Little Data é uma empresa especializada em estratégia, coleta e processamento de dados, comprometida com a excelência na entrega de soluções digitais para o Portal Sebrae/SC. Nossa atuação é orientada por metodologias ágeis, qualidade técnica e alinhamento contínuo com os stakeholders do contrato.`,
} as const;
```

---

## TypeScript interfaces

Arquivo: `lib/types.ts`

```typescript
// ClickUp entities
export interface CUWorkspace { id: string; name: string; }
export interface CUSpace     { id: string; name: string; }
export interface CUList      { id: string; name: string; folderName?: string; }
export interface CUAssignee  { id: number; username: string; email: string; profilePicture?: string; }
export interface CUTag       { name: string; tag_bg?: string; tag_fg?: string; }
export interface CUAttachment {
  id: string;
  title: string;
  extension: string;
  url: string;
  thumbnail_small?: string;
  thumbnail_large?: string;
}
export interface CUTask {
  id: string;
  name: string;
  description?: string;
  status: { status: string; color: string; };
  assignees: CUAssignee[];
  tags: CUTag[];
  time_spent?: number;       // milliseconds
  date_done?: string;        // timestamp ms as string
  attachments?: CUAttachment[];
}

// Report form state
export interface TeamMember {
  name: string;
  role: string;
}

export interface TaskEvidence {
  taskId: string;
  images: string[];          // base64 data URLs, built client-side
}

export interface ReportFormData {
  // Step 1
  workspaceId: string;
  spaceId: string;
  listId: string;
  dateStart: string;         // YYYY-MM-DD
  dateEnd: string;           // YYYY-MM-DD

  // Step 2
  selectedTaskIds: string[];

  // Step 3
  projectName: string;
  sprintLabel: string;       // e.g. "Sprint 2" or "Fase 1 - Arquitetura"
  periodLabel: string;       // e.g. "09/04 a 24/04/2026"
  elaborationDate: string;   // YYYY-MM-DD
  pmName: string;
  contractManager: string;
  complexity: 'Normal' | 'Média' | 'Alta';
  totalHours: string;
  team: TeamMember[];
  taskEvidences: TaskEvidence[];   // imagens por task (base64)
  boardScreenshot: string | null;  // base64
  burndownScreenshot: string | null; // base64

  // Step 4
  storiesPlanned: number;
  storiesDone: number;
  iasStatus: string;
}

// Payload sent to POST /api/generate-report
export interface GenerateReportPayload {
  tasks: CUTask[];           // full task objects with description
  formData: ReportFormData;
}
```

---

## API Routes — especificação detalhada

### `GET /api/workspaces`
Chama `GET https://api.clickup.com/api/v2/team` com o header `Authorization: ${CLICKUP_API_KEY}`.
Retorna `{ workspaces: CUWorkspace[] }`.

### `GET /api/spaces?workspaceId=`
Chama `/api/v2/team/{workspaceId}/space?archived=false`.
Retorna `{ spaces: CUSpace[] }`.

### `GET /api/lists?spaceId=`
Chama em paralelo:
- `/api/v2/space/{spaceId}/list?archived=false` (listas sem pasta)
- `/api/v2/space/{spaceId}/folder?archived=false` → para cada pasta: `/api/v2/folder/{folderId}/list?archived=false`

Retorna `{ lists: CUList[] }` com `folderName` preenchido quando a lista está dentro de uma pasta.

### `GET /api/tasks?listId=&dateStart=&dateEnd=`
Chama `/api/v2/list/{listId}/task` com params:
- `include_closed=true`
- `subtasks=true`
- `date_done_gt={dateStartTimestamp}`
- `date_done_lt={dateEndTimestamp}`

Se retornar 0 tarefas, chama novamente sem filtro de data para mostrar todas.
Lida com paginação (page=0, 1, 2... enquanto `tasks.length === 100`).
Retorna `{ tasks: CUTask[] }`.

### `GET /api/task-detail?taskId=`
Chama `/api/v2/task/{taskId}?include_subtasks=true`.
Retorna o objeto completo da task incluindo `attachments`, `description`, `time_spent`.

### `GET /api/proxy-image?url=`
**Resolve o problema de CORS.** Como roda server-side no Vercel, não há restrição de origem.
- Recebe a URL do anexo do ClickUp (pre-assinada, não precisa de auth header)
- Faz `fetch(url)` server-side
- Retorna o binário da imagem com o `Content-Type` correto

Importante: validar que a URL pertence ao domínio `clickup-attachments.com` para evitar uso como proxy aberto.

### `POST /api/generate-report`
Recebe `GenerateReportPayload` como JSON.
Executa a geração do `.docx` server-side (ver seção abaixo).
Retorna o arquivo binário com headers:
```
Content-Type: application/vnd.openxmlformats-officedocument.wordprocessingml.document
Content-Disposition: attachment; filename="SEBRAE - Relatório de evidência - {projectName}.docx"
```

---

## Estrutura do documento .docx

Baseada nos relatórios reais analisados. Usar a lib `docx` (npm) server-side.

**Configuração de página:**
```typescript
// A4, margens de 1 inch
page: {
  size: { width: 11906, height: 16838 },
  margin: { top: 1200, right: 1200, bottom: 1200, left: 1200 }
}
```

**Footer padrão em todas as páginas:**
```
JUST A LITTLE DATA  I  CNPJ: 30.964.575/0001-95  I  Rua Iguatemi, 236 - Itaim Bibi, CEP: 01451-010, SP - BRASIL
www.just.bi
```

**Seções do documento (em ordem):**

#### 1. Capa
- "Projeto Sebrae - SC" (subtítulo cinza)
- "Relatório de evidência – {projectName}" (título principal, bold, grande)
- "{sprintLabel}" se informado
- "{periodLabel}" se informado
- Espaço
- "JUST A LITTLE DATA" + "www.just.bi"

#### 2. Índice
Itens:
- I / Informações de contrato
- II / Equipe atuante
- III / Plano de Trabalho - {projectName}
- IV / Descrição das tarefas executadas
- V / Relatórios e indicadores
- SOBRE A JUST

#### 3. Seção I — Informações de contrato
Campos em formato **Label:** Valor:
- Data da elaboração: {elaborationDate formatada dd/mm/yyyy}
- Fornecedor: {FIXED}
- Representante da contratada: {FIXED}
- Gestor do contrato: {contractManager} — Fiscal do contrato: {FIXED.fiscal}
- Gestor do Projeto pela contratada: {pmName}
- Modalidade da compra: {FIXED}
- Número Contrato: {FIXED} — Data da vigência: {FIXED}
- Complexidade: {complexity}
- Objeto do contrato: {FIXED — parágrafo separado}

#### 4. Seção II — Equipe atuante
Uma linha por membro: **{role}:** {name}

#### 5. Seção III — Plano de Trabalho
- "{totalHours} Horas" (bold, se informado)
- "Estórias:" (label)
- Tabela com colunas: **ID Task | Descrição | Data Finalização | HS Executadas**
  - Cabeçalho: fundo `#1a1a2e`, texto branco
  - ID Task: fonte monospace, tamanho menor
  - HS Executadas: converter `time_spent` (ms) para formato `HH:MM:SS`
  - Largura: 9026 DXA total (A4 com margens de 1200 DXA cada lado)
  - Colunas: [1800, 4500, 1600, 1126] DXA

#### 6. Seção IV — Descrição das tarefas executadas
Para cada task selecionada (numeradas 1, 2, 3...):
- **Heading2:** `{n}. {task.name}`
- **Responsável/Papel:** `{role}: {assignee.username}` — detectar o papel pelo `state.team`
- **Descrição:** `{task.description}` (ou "Conforme evidências em anexo." se vazia)
- **Imagens:** todas as imagens da `taskEvidences` para essa task
  - Recebidas como base64 no payload, converter para `Buffer` antes de passar ao `ImageRun`
  - `type`: detectar pela extensão ou default `"png"`
  - `transformation: { width: 580, height: 360 }` — manter proporção se possível
- Page break após cada task

#### 7. Seção V — Relatórios e indicadores

**Board Clickup**
- Screenshot do board (imagem base64 → Buffer)

**Indicador de Produtividade Ágil (IPA)**
- "Fórmula do indicador:" (bold)
- `IPA Total = 100 * soma (Pr / Pp) = {ipaPct}%`
- "Planejado VS Realizado:" (bold)
- `{storiesPlanned} estórias planejadas / {storiesDone} estórias realizadas`

**Gráfico de Burndown**
- Texto descritivo fixo sobre as linhas azul/vermelha
- Screenshot do burndown

**Aceitação da Sprint/Entrega (IAS)**
- "Fórmula do indicador:" (bold)
- `Qi (1) + Qp (1) /3) x 100 = 100%`
- `{iasStatus}` (texto livre do PM)

#### 8. Sobre a Just
- Texto fixo de `SEBRAE_FIXED.sobreJust`
- Data por extenso no topo (ex: "17 de Junho de 2026")

---

## Frontend — Wizard React (4 steps)

O wizard não precisa mais do Step de "Conexão ClickUp" pois a API key está no servidor.

### Step 1 — Selecionar Board
- Ao montar: `GET /api/workspaces` → popula dropdown de workspaces
- Ao selecionar workspace: `GET /api/spaces?workspaceId=` → popula spaces
- Ao selecionar space: `GET /api/lists?spaceId=` → popula listas
- Inputs de data início/fim (default: últimos 31 dias)
- Botão "Carregar Tarefas"

### Step 2 — Selecionar Tarefas
- Ao entrar: `GET /api/tasks?listId=&dateStart=&dateEnd=`
- Exibir tasks agrupadas por tag (primeira tag da task; sem tag = "Sem categoria")
- Por task: checkbox, nome, assignees, horas (converter ms), data de conclusão, quantidade de anexos
- Contador de selecionadas
- Botão "Próximo"

### Step 3 — Dados do Relatório
Ao entrar neste step:
1. Para cada task selecionada: `GET /api/task-detail?taskId=` (em paralelo com `Promise.all`)
2. Para cada anexo de imagem encontrado: `GET /api/proxy-image?url=` → converter resposta para base64 → armazenar em `taskEvidences`
3. Mostrar progresso durante o carregamento

Formulário:
- **Nome do projeto** (auto-preenchido com nome da lista, editável)
- **Sprint/Fase** (opcional)
- **Período da entrega** (opcional, ex: "09/04 a 24/04/2026")
- **Data de elaboração** (default: hoje)
- **Gestor do Projeto (PM)** (obrigatório)
- **Gestor do Contrato — Sebrae** (obrigatório)
- **Complexidade** (Normal / Média / Alta)
- **Total de horas** (opcional)
- **Equipe atuante** — auto-preenchida pelos assignees das tasks selecionadas; editável (nome + papel por membro); botão "+ Adicionar membro"
- **Evidências por tarefa** — para cada task: thumbnails das imagens já baixadas automaticamente + botão de upload manual como fallback
- **Screenshot do Board ClickUp** — upload obrigatório
- **Screenshot do Gráfico de Burndown** — upload obrigatório

### Step 4 — Métricas e Gerar
- **IPA:** inputs de estórias planejadas e realizadas → calcula e exibe fórmula em tempo real
- **IAS:** textarea de status de aceitação
- Botão **"Gerar Relatório .docx"**:
  - Monta `GenerateReportPayload` com todos os dados do form + tasks completas + imagens base64
  - `POST /api/generate-report`
  - Recebe o blob binário e dispara download automático

---

## Fluxo de imagens (client → server)

```
[Cliente]
  └─ Ao entrar no Step 3:
       ├─ GET /api/task-detail?taskId= (para cada task)
       └─ GET /api/proxy-image?url= (para cada anexo imagem)
            └─ Response: binary image
                 └─ Converter para base64 no cliente (FileReader ou Response.blob + blobToBase64)
                      └─ Armazenar em state: taskEvidences[taskId] = [base64, ...]

[POST /api/generate-report]
  └─ Recebe base64 strings no payload
       └─ Buffer.from(base64, 'base64') → passar ao ImageRun da lib docx
```

---

## Comportamento da geração de horas

Converter `time_spent` (ms) para `HH:MM:SS`:
```typescript
function msToHHMMSS(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
```

---

## Design visual

Manter identidade visual da ferramenta atual:
- **Cor primária:** `#1a1a2e` (azul escuro — JUST brand)
- **Cor accent:** `#e63946` (vermelho — linha de progresso, botão gerar)
- **Tipografia:** sistema (`-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif`)
- **Cards:** bordas `#e5e5e5`, border-radius `12px`, fundo branco
- **Top bar:** fundo `#1a1a2e`, texto branco, borda inferior `3px solid #e63946`
- **Botão primário:** `#1a1a2e`; **Botão gerar:** `#e63946`

Tailwind CSS é usado para implementar — configurar o `tailwind.config.ts` com as cores customizadas acima.

---

## Ordem de implementação sugerida

1. `npx create-next-app@latest` com TypeScript + Tailwind + App Router
2. `lib/types.ts` e `lib/constants.ts`
3. `lib/clickup.ts` — funções de chamada à API com `CLICKUP_API_KEY`
4. Todas as API Routes (workspaces → spaces → lists → tasks → task-detail → proxy-image)
5. `lib/docx-generator.ts` — geração completa do Word
6. `POST /api/generate-report` — usando o gerador
7. Componentes UI base (`Spinner`, `Alert`, `TeamEditor`, `EvidenceTaskCard`, `ScreenshotUpload`)
8. `WizardShell` com gerenciamento de estado global do wizard (React Context ou useState elevado)
9. `Step1Board` → `Step2Tasks` → `Step3ReportData` → `Step4Metrics`
10. Página principal em `app/gerador/page.tsx`
11. `.env.example` e `README.md` com instruções de setup e deploy

---

## Deploy no Vercel

```bash
# 1. Push para GitHub
git init && git add . && git commit -m "initial"
git remote add origin https://github.com/{user}/{repo}.git
git push -u origin main

# 2. Importar projeto no vercel.com
# 3. Adicionar env var: CLICKUP_API_KEY=pk_xxx
# 4. Deploy automático a cada push na main
```

Não é necessário `vercel.json` para configuração adicional — Next.js é detectado automaticamente.

---

## Observações importantes

- **Sem autenticação** (MVP) — a URL do Vercel é o único controle de acesso
- A API Key do ClickUp dá acesso a **todos os workspaces** do usuário que gerou a key — orientar o time a usar uma key de uma conta de serviço/admin se disponível
- O `proxy-image` deve validar que a URL recebida é do domínio `clickup-attachments.com` para não virar proxy aberto
- A geração do `.docx` pode ser pesada com muitas imagens — considerar `maxDuration: 60` na route do generate-report (Vercel Pro permite até 300s; free tier tem limite de 10s para serverless — usar **Edge Runtime não é opção** pois `docx` não roda em edge; para o free tier considerar Vercel's `maxDuration` via `export const maxDuration = 60` que é suportado no plano hobby para funções de até 60s)
- Imagens base64 grandes no payload: considerar comprimir ou limitar resolução no proxy-image antes de retornar ao cliente

---

## ⚠️ Nota sobre a versão do Next.js instalada

O `create-next-app` instalou uma versão recente do Next.js que pode conter **breaking changes** em relação a versões anteriores (APIs, convenções e estrutura de arquivos podem diferir). Antes de escrever código que dependa de APIs específicas do framework, **consultar o guia em `node_modules/next/dist/docs/`** e respeitar avisos de depreciação. (Conteúdo originalmente em `AGENTS.md`.)
