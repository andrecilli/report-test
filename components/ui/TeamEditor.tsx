'use client';

import type { TeamMember } from '@/lib/types.ts';

interface TeamEditorProps {
  team: TeamMember[];
  onChange: (team: TeamMember[]) => void;
}

export function TeamEditor({ team, onChange }: TeamEditorProps) {
  function update(index: number, patch: Partial<TeamMember>) {
    onChange(team.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  }
  function remove(index: number) {
    onChange(team.filter((_, i) => i !== index));
  }
  function add() {
    onChange([...team, { name: '', role: '' }]);
  }

  return (
    <div className="space-y-2">
      {team.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhum membro adicionado.</p>
      ) : null}

      {team.map((m, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="text"
            value={m.name}
            onChange={(e) => update(i, { name: e.target.value })}
            placeholder="Nome"
            className="flex-1 rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none"
          />
          <input
            type="text"
            value={m.role}
            onChange={(e) => update(i, { role: e.target.value })}
            placeholder="Papel (ex.: Desenvolvedora)"
            className="flex-1 rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none"
          />
          <button
            type="button"
            onClick={() => remove(i)}
            className="flex-none rounded-md px-3 py-2 text-sm text-just-accent hover:bg-red-50"
            aria-label={`Remover ${m.name || 'membro'}`}
          >
            Remover
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={add}
        className="rounded-md border border-just-dark px-3 py-2 text-sm font-medium text-just-dark hover:bg-just-dark hover:text-white"
      >
        + Adicionar membro
      </button>
    </div>
  );
}
