# Plano de Desenvolvimento, Teste e Validação
## Gerador de Relatório de Evidências — Sebrae

Documento operacional para guiar a implementação descrita em [CLAUDE.md](CLAUDE.md).
Cada fase é incremental e **só avança quando seus critérios de validação passam**.

**Convenções de status:** `⬜ pendente` · `🟡 em andamento` · `✅ concluído`

---

## Visão geral das fases

| Fase | Entrega | Validável de forma isolada? |
|------|---------|------------------------------|
| 0 | Setup do projeto e infraestrutura | Sim — app sobe em branco |
| 1 | Fundação (types, constants, design tokens) | Sim — compila e tipa |
| 2 | Camada ClickUp (`lib/clickup.ts`) | Sim — testes de unidade/integração |
| 3 | API Routes de leitura (workspaces→proxy-image) | Sim — testáveis via cURL/REST |
| 4 | Gerador de `.docx` (`lib/docx-generator.ts`) | Sim — gera arquivo com mock |
| 5 | API Route de geração (`generate-report`) | Sim — POST retorna binário |
| 6 | Componentes UI base | Sim — Storybook/página de teste |
| 7 | Wizard e estado global | Sim — navegação entre steps |
| 8 | Steps 1→4 integrados | Sim — fluxo ponta a ponta |
| 9 | Integração E2E + hardening | Sim — relatório real gerado |
| 10 | Deploy Vercel + validação em produção | Sim — URL pública funcional |

> **Princípio:** backend e geração de documento antes do frontend. Assim, quando o wizard for montado, todos os endpoints já estarão testados e estáveis.

---

## FASE 0 — Setup do projeto e infraestrutura ✅ CONCLUÍDA

**Objetivo:** repositório executável com toolchain configurada.

> **⚠️ Stack real instalada (difere do CLAUDE.md):** `create-next-app` instalou
> **Next.js 16.2.9 + React 19.2 + Tailwind CSS v4**. Isso muda duas coisas em
> relação ao plano original:
> 1. **Tailwind v4 não usa `tailwind.config.ts`.** As cores da marca são definidas
>    via `@theme` em [app/globals.css](app/globals.css) (`--color-just-dark`,
>    `--color-just-accent`, `--color-just-border`, `--radius-card`), gerando as
>    utilities `bg-just-dark`, `text-just-accent`, etc.
> 2. **Next 16 / React 19** podem ter breaking changes — consultar
>    `node_modules/next/dist/docs/` antes de usar APIs específicas (ver nota em
>    [CLAUDE.md](CLAUDE.md) e [AGENTS.md](AGENTS.md)).

### Desenvolvimento
- [x] `create-next-app` (TypeScript + Tailwind + App Router + ESLint) — criado em pasta temp e mesclado na raiz (preservando `.git`, `CLAUDE.md`, etc.)
- [x] Cores da marca configuradas via `@theme` no `globals.css` (Tailwind v4)
- [x] `.env.local` e `.env.example` com `CLICKUP_API_KEY` criados
- [x] Dependência `docx` (^9.7.1) instalada
- [x] Scripts no `package.json` (`dev`, `build`, `lint`, `typecheck`)
- [x] `.gitignore` cobrindo `.env*`, `node_modules`, `.next` (gerado pelo Next)

### Testes
- [x] `npm run dev` sobe sem erros em `localhost:3000` → **HTTP 200**
- [x] `npm run build` conclui sem erros
- [x] `npm run typecheck` (`tsc --noEmit`) passa

### Critério de validação ✅
- App inicia, build limpa, `.env.local` **não** versionado (`git check-ignore` confirma), tokens de cor da marca acessíveis via Tailwind v4. **TODOS OS CRITÉRIOS PASSARAM.**

---

## FASE 1 — Fundação (tipos, constantes, tokens) ✅ CONCLUÍDA

**Objetivo:** contratos de dados e dados fixos prontos antes de qualquer lógica.

> **Decisões desta fase:**
> - Testes usam o **test runner nativo do Node 24** (`node --test`), sem dependências
>   extras. Arquivos `*.test.ts` rodam direto via type-stripping do Node.
> - `tsconfig.json` ganhou `allowImportingTsExtensions: true` para permitir o import
>   `./utils.ts` exigido pelo loader ESM do Node (compatível com `noEmit`).
> - Além dos 4 helpers do plano, foram adicionados `dateByExtenso` (seção "Sobre a
>   Just") e `calcIPA` (Step 4) — ambos puros e testados.
> - Tokens de cor já validados no build da Fase 0 (não foi criada página de sandbox).

### Desenvolvimento
- [x] [lib/types.ts](lib/types.ts) — todas as interfaces do CLAUDE.md (+ tipo `Complexity`)
- [x] [lib/constants.ts](lib/constants.ts) — `SEBRAE_FIXED` + `FOOTER_LINE_*` + `BRAND`
- [x] [lib/utils.ts](lib/utils.ts) — `msToHHMMSS`, `formatDateBR`, `dateByExtenso`, `dateToTimestamp`, `extrairExtensao`, `calcIPA`
- [x] Tokens de cor/tipografia no Tailwind v4 (validados no build)

### Testes
- [x] `npm run typecheck` passa com os novos arquivos
- [x] `npm test` — **6/6 suites verdes** ([lib/utils.test.ts](lib/utils.test.ts)): `msToHHMMSS`, `formatDateBR`, `dateByExtenso`, `dateToTimestamp` (UTC), `extrairExtensao`, `calcIPA`
- [x] `npm run build` continua passando após mudança no tsconfig

### Critério de validação ✅
- Helpers cobertos por testes verdes. **PENDENTE (revisão humana):** conferir cada
  valor de `SEBRAE_FIXED` contra o contrato — valores legais não podem estar errados.

---

## FASE 2 — Camada ClickUp (`lib/clickup.ts`) ✅ CONCLUÍDA

**Objetivo:** isolar TODA comunicação com a API ClickUp em funções server-side testáveis.

> **Decisões desta fase:**
> - `getLists` usa as listas **embutidas** na resposta de `/folder` (evita N+1
>   chamadas), com fallback para `/folder/{id}/list` caso a pasta não traga `lists`.
> - `ClickUpError` (status + body) escrita **sem parameter properties** por causa do
>   type-stripping dos testes (ver memória do projeto).
> - Wrapper `clickupFetch`: Authorization, timeout via AbortController, retry em 429
>   (respeita `Retry-After`), erros tipados.

### Desenvolvimento
- [x] [getWorkspaces()](lib/clickup.ts) — `GET /team`
- [x] [getSpaces(workspaceId)](lib/clickup.ts)
- [x] [getLists(spaceId)](lib/clickup.ts) — listas soltas + pastas em paralelo (`folderName`)
- [x] [getTasks(listId, dateStart?, dateEnd?)](lib/clickup.ts) — paginação + fallback sem data
- [x] [getTaskDetail(taskId)](lib/clickup.ts)
- [x] [fetchAttachmentBinary(url)](lib/clickup.ts) — validação de domínio `clickup-attachments.com`
- [x] Wrapper central de fetch (Authorization, timeout, erro tipado, retry 429)

### Testes
- [x] **Unitário** — validação de domínio do proxy ([lib/clickup.test.ts](lib/clickup.test.ts), 4 casos, roda sem key)
- [x] `npm run typecheck` passa
- [x] **Integração real** executada (`node --env-file=.env.local scripts/test-clickup.ts`):
      1 workspace, 9 spaces, listas com `folderName`, **1795 tasks** (paginação ≥100 OK),
      task-detail OK, rejeição de domínio externo OK
- [x] Download de anexo real validado via proxy-image (ver Fase 3)

### Critério de validação ✅
- **TODOS OS CRITÉRIOS PASSARAM** com dados reais do workspace "Just BI".

---

## FASE 3 — API Routes de leitura ✅ CONCLUÍDA

**Objetivo:** expor a camada ClickUp via HTTP, sem nunca vazar a key ao cliente.

> **Decisões desta fase:**
> - Helper [lib/http.ts](lib/http.ts) (`errorResponse`/`badRequest`) padroniza
>   respostas `{ error }` — `ClickUpError` preserva status; erros genéricos viram
>   500 com mensagem neutra (detalhe só no log).
> - Todas as rotas com `export const dynamic = 'force-dynamic'` (sempre frescas).
> - Imports `.ts` funcionam no Turbopack (graças a `allowImportingTsExtensions`).

### Desenvolvimento
- [x] [GET /api/workspaces](app/api/workspaces/route.ts)
- [x] [GET /api/spaces?workspaceId=](app/api/spaces/route.ts)
- [x] [GET /api/lists?spaceId=](app/api/lists/route.ts)
- [x] [GET /api/tasks?listId=&dateStart=&dateEnd=](app/api/tasks/route.ts) — datas YYYY-MM-DD → ms (fim do dia inclusivo)
- [x] [GET /api/task-detail?taskId=](app/api/task-detail/route.ts)
- [x] [GET /api/proxy-image?url=](app/api/proxy-image/route.ts) — Content-Type correto + validação de domínio
- [x] Padrão de resposta de erro consistente (`{ error }` + status HTTP)

### Testes (via cURL com a key real)
- [x] Cada GET retorna o shape esperado (HTTP 200) — cadeia workspace→space→list→tasks→detail percorrida
- [x] `proxy-image` baixou **PNG real** (41.198 bytes, 961×528, assinatura PNG válida, `image/png`)
- [x] `proxy-image` com URL externa → **400**
- [x] Requisição sem parâmetro obrigatório → **400** com mensagem clara (spaces/tasks/proxy-image)
- [x] `task-detail` com ID inválido → erro do ClickUp propagado (401)
- [x] `npm run build` lista as 6 rotas como dinâmicas (ƒ)

### Critério de validação ✅
- **TODOS OS CRITÉRIOS PASSARAM.** Os 6 endpoints respondem com dados reais; cadeia
  completa percorrível; segurança do proxy comprovada com imagem real.

---

## FASE 4 — Gerador de `.docx` (`lib/docx-generator.ts`) 🟡 IMPLEMENTADA (revisão visual humana pendente)

**Objetivo:** função pura que recebe `GenerateReportPayload` e devolve `Buffer` do Word.

> **Decisões desta fase:**
> - Detecção de dimensões de PNG/JPEG embutida ([intrinsicSize](lib/docx-generator.ts))
>   para manter proporção (downscale a ≤580px largura / ≤760px altura). Formatos não
>   suportados pela lib (ex.: webp) são ignorados sem quebrar.
> - Imagens entram como data URL base64 → `Buffer` → `ImageRun` (com `type` exigido
>   pela docx v9). Imagens idênticas são deduplicadas automaticamente pela lib.
> - Helper `tsToDateBR` (utils) formata `date_done` (ms) para dd/mm/yyyy na tabela.

### Desenvolvimento
- [x] Página A4 + margens (1200) + footer padrão (CNPJ + site) em todas as páginas
- [x] Seção 1 — Capa
- [x] Seção 2 — Índice
- [x] Seção 3 — Informações de contrato (labels + valores fixos)
- [x] Seção 4 — Equipe atuante
- [x] Seção 5 — Plano de Trabalho (tabela, cabeçalho `#1a1a2e`/branco, ID monospace, HH:MM:SS)
- [x] Seção 6 — Descrição das tarefas (heading + responsável + imagens + page break)
- [x] Seção 7 — Relatórios e indicadores (board, IPA, burndown, IAS)
- [x] Seção 8 — Sobre a Just (data por extenso)

### Testes
- [x] [scripts/test-docx.ts](scripts/test-docx.ts) com payload mock (3 tasks, PNGs reais gerados, screenshots) → `output-test.docx` (14 KB, "Microsoft Word 2007+")
- [x] **Inspeção estrutural** (unzip): 8 seções presentes, 1 tabela, 5 posicionamentos de imagem (4 mídias únicas), 2 page breaks, footer com CNPJ+site
- [x] Caso de borda: task sem descrição → "Conforme evidências em anexo." ✔
- [x] Caso de borda: task sem imagens (86a1qu7ue) → não quebra ✔
- [x] Caso de borda: `totalHours`/screenshots vazios → tratados por condicionais
- [x] Imagem 900×500 sofre downscale proporcional (mantém proporção)
- [ ] **Revisão visual humana** — abrir `output-test.docx` no Word e comparar com um relatório real

### Critério de validação ✅
- Documento válido e estruturalmente completo (confirmado por inspeção). **PENDENTE:**
  revisão visual humana abrindo o arquivo e comparando com um relatório real do contrato.

---

## FASE 5 — API Route de geração (`POST /api/generate-report`) ✅ CONCLUÍDA

**Objetivo:** receber payload via HTTP e retornar o `.docx` para download.

> **Decisões desta fase:**
> - Nome do arquivo com **ASCII fallback + `filename*=UTF-8''`** (RFC 5987) para
>   lidar com acentos em "Relatório"/"evidência" sem corromper o header.
> - Nome do projeto sanitizado (remove `\ / : * ? " < > |`) para filename válido.

### Desenvolvimento
- [x] [app/api/generate-report/route.ts](app/api/generate-report/route.ts) — parse + validação básica
- [x] Chama `docx-generator` e retorna binário com Content-Type + Content-Disposition + Content-Length
- [x] `export const maxDuration = 60`
- [x] Erros tratados via `errorResponse`/`badRequest` (sem stack ao cliente)

### Testes (cURL ao vivo)
- [x] POST com payload mock → **HTTP 200, .docx válido** (12.896 bytes, "Microsoft Word 2007+")
- [x] Header `Content-Disposition` = `SEBRAE - Relatório de evidência - Campanha CRM Sebrae.docx` (com fallback ASCII + UTF-8)
- [x] Content-Type e Content-Length corretos
- [x] Payload sem `tasks` → **400** claro
- [x] JSON inválido → **400** claro
- [x] Inspeção: docx da rota com seções e imagens íntegras

### Critério de validação ✅
- **TODOS OS CRITÉRIOS PASSARAM.** POST end-to-end retorna documento íntegro com
  headers de download corretos.

---

## FASE 6 — Componentes UI base ✅ CONCLUÍDA

**Objetivo:** blocos visuais reutilizáveis, isolados do fluxo do wizard.

> **Decisões desta fase:**
> - Helper [file-utils.ts](components/ui/file-utils.ts) (`fileToDataUrl`/`filesToDataUrls`)
>   centraliza a conversão File→base64 no cliente.
> - Componentes interativos são `'use client'` e **controlados** (estado via props +
>   `onChange`), prontos para o estado global do wizard.
> - Página [/sandbox](app/sandbox/page.tsx) criada para validação visual (será
>   removida antes do deploy ou mantida como referência interna).

### Desenvolvimento
- [x] [Spinner](components/ui/Spinner.tsx)
- [x] [Alert](components/ui/Alert.tsx) (sucesso/erro/info, com `onClose` opcional)
- [x] [TeamEditor](components/ui/TeamEditor.tsx) (nome + papel, adicionar/remover)
- [x] [EvidenceTaskCard](components/ui/EvidenceTaskCard.tsx) (thumbnails + remover + upload manual)
- [x] [ScreenshotUpload](components/ui/ScreenshotUpload.tsx) (preview, substituir, remover)

### Testes
- [x] `/sandbox` renderiza todos os componentes (HTTP 200, sem erros no log)
- [x] `npm run typecheck` limpo · `npm run lint` sem erros · `npm run build` OK
- [x] Cores da marca geradas no CSS do Tailwind v4 (`#1a1a2e`/`#e63946`) e classes resolvem
- [ ] **Interação humana** (opcional): abrir `/sandbox` e testar add/remove/upload no navegador

### Critério de validação ✅
- Todos os componentes montam, seguem o design system e são controlados por
  callbacks. Pronto para plugar no estado do wizard.

---

## FASE 7 — Wizard e estado global ✅ CONCLUÍDA

**Objetivo:** casca de navegação com estado compartilhado entre os 4 steps.

> **Decisões desta fase:**
> - Estado global via **React Context** ([WizardContext](components/wizard/WizardContext.tsx)):
>   `formData` + `updateForm`, `step`/`goNext`/`goBack`/`goToStep`, `availableTasks`
>   (Step 2) e `detailedTasks` (Step 3 → payload), e `isStepValid(n)`.
> - Datas-padrão (últimos 31 dias / hoje) definidas em `useEffect` no cliente para
>   evitar hydration mismatch (SSR em UTC vs fuso local) — regra de lint suprimida
>   pontualmente com justificativa.
> - Validação por step centralizada em `isStepValid`; "Próximo" desabilita quando inválido.
> - `/` faz `redirect('/gerador')`.

### Desenvolvimento
- [x] [WizardShell](components/wizard/WizardShell.tsx) — top bar, barra de progresso clicável, navegação
- [x] Estado global do `ReportFormData` via Context
- [x] Validação de avanço por step (não avança incompleto)
- [x] Estado preservado ao navegar (mantido no provider)
- [x] Stubs dos 4 steps (preenchidos na Fase 8) + [/gerador](app/gerador/page.tsx) + redirect em `/`

### Testes
- [x] `npm run typecheck`/`lint`/`build` limpos
- [x] `/` → **307** para `/gerador`; `/gerador` → HTTP 200
- [x] Casca renderiza: top bar, progresso (Board/Tarefas/Dados/Métricas), Step 1, Anterior/Próximo
- [x] Sem erros de hidratação no log
- [ ] **Interação humana** (opcional): clicar Próximo/Anterior e ver o bloqueio por validação

### Critério de validação ✅
- Esqueleto do wizard navegável com steps placeholder; estado vive no provider.

---

## AJUSTE — Ordenação por tag + badge de status no Step 2 ✅ CONCLUÍDO

- [x] Ordenação dos grupos: **"faturar" → "faturado" → demais (alfabética ASC) → "Sem categoria"** ([Step2Tasks](components/wizard/Step2Tasks.tsx) `compareTags`)
- [x] Nova **badge de STATUS** por tarefa, refletindo texto e cor do ClickUp (`StatusBadge`), com cor de texto por contraste (`textColorFor`)
- [x] Validado com dados reais: status `done`/#008844, `producao`/#b660e0, `homologacao`/#0f9d9f vêm com cor; tags ordenam corretamente; typecheck/lint/build limpos
- [ ] **Conferência visual humana** no navegador

---

## FIX — Payload derivado da seleção (bug: 8 subtarefas viravam 3 no .docx) ✅ CONCLUÍDO

**Sintoma:** com 8 subtarefas selecionadas, o relatório saía com só 3 (e sem o cabeçalho do pai).

**Causa raiz:** o payload era montado a partir de `detailedTasks`, um estado React
mutável preenchido dentro do `reconcile` assíncrono — que podia **dessincronizar da
seleção** (re-entrada no step, reload no Step 2, rate limit, StrictMode). A lógica de
hierarquia em si estava correta (reproduzido com dados reais → 9 tarefas).

**Correção (payload determinístico, derivado da fonte da verdade):**
- [x] [lib/report.ts](lib/report.ts) — `buildReportTasks(selectedIds, cache, availableTasks)` (puro) + `mapPool` (concorrência limitada). 5 testes novos.
- [x] [WizardContext](components/wizard/WizardContext.tsx) — `detailsCache` append-only + `cacheDetails` + flag `evidencesLoading` (removido o `detailedTasks` mutável)
- [x] [Step3ReportData](components/wizard/Step3ReportData.tsx) — `reconcile` só popula cache + baixa evidências (com `mapPool`, limite 5); folhas derivadas via `buildReportTasks`
- [x] [Step4Metrics](components/wizard/Step4Metrics.tsx) — payload derivado via `buildReportTasks`; botão Gerar travado enquanto `evidencesLoading`
- [x] Validado com dados reais: 8 selecionadas → docx com cabeçalho do pai + Seção IV numerada **1 a 8**; `npm test` 20/20; build limpo
- [ ] **Re-teste E2E humano** do cenário exato (8 subtarefas → .docx)

---

## AJUSTE — Hierarquia de tarefas (pai → subtarefas) ✅ CONCLUÍDO

Pedido do PM: refletir a hierarquia do ClickUp no Step 2 (e no relatório).

> **Decisões aplicadas:** agrupa por tag (da raiz) e aninha subtarefas; pai fora do
> período é buscado para virar cabeçalho; seleção do pai cascateia nas subtarefas
> (checkbox parcial); no `.docx` o pai é cabeçalho **sem horas** e as subtarefas levam
> as horas reais (sem dobrar o total).

- [x] [lib/types.ts](lib/types.ts) — `parent` e `topLevelParent` no `CUTask`
- [x] [lib/clickup.ts](lib/clickup.ts) — mapeamento dos campos
- [x] [lib/hierarchy.ts](lib/hierarchy.ts) — `buildForest`/`flattenForest`/`leafIdsUnder`/`parentIds` (+ 4 testes, 15/15 verdes)
- [x] [Step2Tasks](components/wizard/Step2Tasks.tsx) — árvore, busca de pais ausentes (multinível), render aninhado, seleção em cascata com estado parcial
- [x] [Step3ReportData](components/wizard/Step3ReportData.tsx) — inclui pais como cabeçalho no payload; evidências/equipe só das folhas
- [x] [lib/docx-generator.ts](lib/docx-generator.ts) — tabela hierárquica (pai sem horas) + Seção IV só com folhas
- [x] Validado: docx gerado com pai "Novo Observatório" como cabeçalho sem horas, subtarefas com horas reais, Seção IV numerada só nas folhas; typecheck/lint/build limpos
- [ ] **Validação visual humana** no navegador (Step 2) e no `.docx`

---

## FASE 8 — Implementação dos Steps 1→4 ✅ CONCLUÍDA

**Objetivo:** ligar UI aos endpoints, step a step.

> **Decisões desta fase:**
> - Módulo [lib/client-api.ts](lib/client-api.ts) centraliza as chamadas às rotas
>   (workspaces/spaces/lists/tasks/task-detail/proxy-image→dataURL), reusado por todos os steps.

### Step 1 — Board ✅
- [x] Carrega workspaces ao montar; cascata workspace→space→lista ([Step1Board](components/wizard/Step1Board.tsx))
- [x] Inputs de data (default últimos 31 dias, do estado global)
- [x] Auto-preenche `projectName` com o nome da lista; pré-seleciona workspace único
- [x] Listas agrupadas por pasta (optgroup); estados de loading/erro
- [x] **Validação:** seleção completa habilita "Próximo" (via `isStepValid(1)`)
- [x] Testado: campos renderizam, endpoints da cascata retornam 200

### Step 2 — Tarefas ✅
- [x] Carrega tasks ao entrar (lista+período); agrupa por primeira tag ("Sem categoria" se nenhuma) ([Step2Tasks](components/wizard/Step2Tasks.tsx))
- [x] Por task: checkbox, nome, assignees, horas (HH:MM:SS), data de conclusão, nº anexos (quando houver)
- [x] Contador de selecionadas + "Selecionar todas"/"Limpar"/marcar grupo
- [x] Guarda tasks no contexto (`availableTasks`); poda seleções inexistentes ao recarregar
- [x] **Validação:** seleção persiste em `selectedTaskIds`; ≥1 habilita "Próximo"
- [x] Testado: endpoint de tasks 200 com tags/assignees/horas/data; typecheck/lint/build limpos
- [x] Observado: erro transitório do ClickUp (503) tratado limpo pelo wrapper

### Step 3 — Dados do Relatório ✅
- [x] `Promise.all` de `task-detail` + download de imagens via `proxy-image`→base64 ([Step3ReportData](components/wizard/Step3ReportData.tsx))
- [x] Barra de progresso (N de M imagens) durante o carregamento
- [x] Reconciliação incremental: só busca detalhes/baixa imagens de tasks novas; preserva uploads manuais; poda desmarcados
- [x] Formulário completo (projeto, sprint, período, datas, complexidade, PM, gestor, horas)
- [x] Equipe auto-preenchida pelos assignees (dedup) + editável (TeamEditor)
- [x] Evidências por tarefa (EvidenceTaskCard) + 2 screenshots obrigatórios (ScreenshotUpload)
- [x] **Validação:** `isStepValid(3)` exige projeto+PM+gestor+2 screenshots para avançar
- [x] Testado: `task-detail` retorna anexo de imagem real; download via proxy provado (Fase 3); typecheck/lint/build limpos

### Step 4 — Métricas e Gerar ✅
- [x] IPA em tempo real (fórmula + planejado/realizado) ([Step4Metrics](components/wizard/Step4Metrics.tsx))
- [x] Textarea IAS
- [x] Resumo (tasks/equipe/screenshots) + botão "Gerar Relatório .docx"
- [x] Monta `GenerateReportPayload` (detailedTasks + formData), POST e download automático ([apiGenerateReport/downloadBlob](lib/client-api.ts))
- [x] Estados de loading/erro/sucesso
- [x] **Validação:** POST `/api/generate-report` já provado na Fase 5; typecheck/lint/build limpos

### Critério de validação ✅
- **Todos os 4 steps implementados e ligados aos endpoints (todos provados ao vivo).**
  Fluxo de ponta a ponta pronto para o teste E2E no navegador (Fase 9).

---

## FASE 9 — Integração E2E + hardening

**Objetivo:** validar o fluxo completo e endurecer pontos frágeis.

### Testes E2E (fluxo real ponta a ponta)
- [ ] Workspace real → space → lista → período → tasks → dados → gerar → abrir `.docx`
- [ ] Conferir relatório gerado contra um relatório real do mesmo projeto
- [ ] Lista grande (>100 tasks) — paginação no fluxo real
- [ ] Tasks com muitos anexos — performance do Step 3 e do generate
- [ ] Task sem imagens / sem descrição / sem horas
- [ ] Reentrar em steps anteriores não corrompe estado/evidências

### Hardening
- [ ] Estados de erro amigáveis em todas as chamadas (timeout, 401, 429, 500)
- [ ] Limite/compressão de resolução das imagens no `proxy-image`
- [ ] Loading states e mensagens em toda operação assíncrona
- [ ] Revisão de segurança: key nunca no cliente; proxy fechado a domínio

### Critério de validação ✅
- Fluxo completo gera relatório fiel ao modelo real, sem travas, com erros tratados. Aprovação de um PM (validação de negócio).

---

## FASE 10 — Deploy Vercel + validação em produção

**Objetivo:** app público e funcional.

### Desenvolvimento
- [ ] Push para GitHub
- [ ] Importar no Vercel; configurar `CLICKUP_API_KEY` nas env vars
- [ ] Confirmar `maxDuration` respeitado no plano em uso
- [ ] `.env.example` e `README.md` (setup + deploy) finalizados

### Testes em produção
- [ ] Fluxo completo na URL do Vercel gera `.docx` corretamente
- [ ] Geração com imagens dentro do limite de tempo da função
- [ ] Key não exposta (checar Network em produção)

### Critério de validação ✅
- Relatório real gerado pela URL pública. Documentação permite a outro dev subir o projeto do zero.

---

## Riscos e pontos de atenção (monitorar ao longo de todas as fases)

| Risco | Mitigação |
|-------|-----------|
| Limite de 10s da função serverless no free tier do Vercel | Comprimir imagens no `proxy-image`; `maxDuration=60`; avaliar plano |
| Payload base64 muito grande no POST | Limitar resolução/qtde de imagens; comprimir antes de armazenar |
| Rate limit (429) da API ClickUp | Retry com backoff no wrapper de fetch |
| Valores legais errados em `constants.ts` | Revisão humana obrigatória contra o contrato (Fase 1) |
| Layout do `.docx` divergir do modelo real | Comparação visual lado a lado nas Fases 4 e 9 |
| API Key indisponível no início | Trabalhar com mocks; marcar validações reais como pendentes |

---

## Definição de "Pronto" (Definition of Done) do MVP

- [ ] Um PM consegue, da URL pública, gerar um relatório completo sem ajuda técnica
- [ ] O `.docx` gerado é visualmente equivalente a um relatório real do contrato Sebrae
- [ ] Nenhuma credencial é exposta ao cliente
- [ ] Documentação permite setup e deploy por outro desenvolvedor
