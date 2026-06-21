'use client';

interface TeamEditorProps {
  team: string[]; // lista de papéis
  onChange: (team: string[]) => void;
}

export function TeamEditor({ team, onChange }: TeamEditorProps) {
  function update(index: number, value: string) {
    onChange(team.map((p, i) => (i === index ? value : p)));
  }
  function remove(index: number) {
    onChange(team.filter((_, i) => i !== index));
  }
  function add() {
    onChange([...team, '']);
  }

  return (
    <div className="space-y-2">
      {team.length === 0 ? (
        <p className="text-sm text-gray-500">Nenhum papel adicionado.</p>
      ) : null}

      {team.map((papel, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            type="text"
            value={papel}
            onChange={(e) => update(i, e.target.value)}
            placeholder="Papel (ex.: PM, Tech Lead, QA, Desenvolvedor Backend)"
            className="flex-1 rounded-md border border-just-border px-3 py-2 text-sm focus:border-just-dark focus:outline-none"
          />
          <button
            type="button"
            onClick={() => remove(i)}
            className="flex-none rounded-md px-3 py-2 text-sm text-just-accent hover:bg-red-50"
            aria-label={`Remover ${papel || 'papel'}`}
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
        + Adicionar papel
      </button>
    </div>
  );
}
