'use client';

import { useId } from 'react';
import { filesToDataUrls } from './file-utils.ts';

interface EvidenceTaskCardProps {
  taskName: string;
  images: string[]; // data URLs base64
  onChange: (images: string[]) => void;
}

export function EvidenceTaskCard({ taskName, images, onChange }: EvidenceTaskCardProps) {
  const inputId = useId();

  async function handleFiles(e: React.ChangeEvent<HTMLInputElement>) {
    if (!e.target.files || e.target.files.length === 0) return;
    const novas = await filesToDataUrls(e.target.files);
    onChange([...images, ...novas]);
    e.target.value = '';
  }

  function remove(index: number) {
    onChange(images.filter((_, i) => i !== index));
  }

  return (
    <div className="rounded-card border border-just-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-just-dark">{taskName}</h4>
        <span className="text-xs text-gray-500">
          {images.length} {images.length === 1 ? 'imagem' : 'imagens'}
        </span>
      </div>

      {images.length > 0 ? (
        <div className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {images.map((img, i) => (
            <div key={i} className="group relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img}
                alt={`Evidência ${i + 1}`}
                className="h-20 w-full rounded-md border border-just-border object-cover"
              />
              <button
                type="button"
                onClick={() => remove(i)}
                className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded-full bg-just-accent text-xs text-white group-hover:flex"
                aria-label={`Remover evidência ${i + 1}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="mb-3 text-sm text-gray-500">Nenhuma evidência baixada para esta tarefa.</p>
      )}

      <label
        htmlFor={inputId}
        className="inline-block cursor-pointer rounded-md border border-just-dark px-3 py-1.5 text-sm text-just-dark hover:bg-just-dark hover:text-white"
      >
        + Adicionar imagem
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFiles}
        className="hidden"
      />
    </div>
  );
}
