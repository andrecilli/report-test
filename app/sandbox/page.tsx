'use client';

import { useState } from 'react';
import { Spinner } from '@/components/ui/Spinner.tsx';
import { Alert } from '@/components/ui/Alert.tsx';
import { TeamEditor } from '@/components/ui/TeamEditor.tsx';
import { ScreenshotUpload } from '@/components/ui/ScreenshotUpload.tsx';
import { EvidenceTaskCard } from '@/components/ui/EvidenceTaskCard.tsx';
import type { TeamMember } from '@/lib/types.ts';

// Thumbnail SVG inline (data URL) só para visualizar o card com imagens.
const demoImg =
  'data:image/svg+xml;base64,' +
  btoa(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="#1a1a2e"/><text x="100" y="65" fill="#e63946" font-size="18" text-anchor="middle" font-family="sans-serif">EVIDÊNCIA</text></svg>',
  );

export default function SandboxPage() {
  const [team, setTeam] = useState<TeamMember[]>([
    { name: 'Helena Oliveira', role: 'Desenvolvedora' },
  ]);
  const [board, setBoard] = useState<string | null>(null);
  const [evidences, setEvidences] = useState<string[]>([demoImg, demoImg]);

  return (
    <main className="mx-auto max-w-3xl space-y-10 p-8">
      <div>
        <h1 className="text-2xl font-bold text-just-dark">Sandbox — Componentes UI</h1>
        <p className="text-sm text-gray-500">Página temporária de validação da Fase 6.</p>
      </div>

      <Section title="Spinner">
        <div className="flex items-center gap-6">
          <Spinner />
          <Spinner size={32} label="Carregando evidências…" />
        </div>
      </Section>

      <Section title="Alert">
        <div className="space-y-3">
          <Alert variant="success">Relatório gerado com sucesso.</Alert>
          <Alert variant="error" onClose={() => {}}>
            Falha ao conectar ao ClickUp.
          </Alert>
          <Alert variant="info">As evidências são baixadas automaticamente.</Alert>
        </div>
      </Section>

      <Section title="TeamEditor">
        <TeamEditor team={team} onChange={setTeam} />
        <pre className="mt-3 rounded bg-gray-50 p-2 text-xs text-gray-600">
          {JSON.stringify(team, null, 2)}
        </pre>
      </Section>

      <Section title="ScreenshotUpload">
        <ScreenshotUpload
          label="Screenshot do Board ClickUp"
          value={board}
          onChange={setBoard}
          required
        />
      </Section>

      <Section title="EvidenceTaskCard">
        <EvidenceTaskCard
          taskName="Desenvolvimento do HTML do disparo"
          images={evidences}
          onChange={setEvidences}
        />
      </Section>

      <Section title="Botões (identidade visual)">
        <div className="flex gap-3">
          <button className="rounded-md bg-just-dark px-4 py-2 text-sm font-medium text-white">
            Botão primário
          </button>
          <button className="rounded-md bg-just-accent px-4 py-2 text-sm font-medium text-white">
            Gerar Relatório
          </button>
        </div>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-just-border bg-white p-5">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-400">{title}</h2>
      {children}
    </section>
  );
}
