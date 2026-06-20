'use client';

import { useId } from 'react';
import { fileToDataUrl } from './file-utils.ts';

interface ScreenshotUploadProps {
  label: string;
  value: string | null; // data URL base64
  onChange: (value: string | null) => void;
  required?: boolean;
}

export function ScreenshotUpload({ label, value, onChange, required }: ScreenshotUploadProps) {
  const inputId = useId();

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToDataUrl(file);
    onChange(dataUrl);
    e.target.value = ''; // permite re-selecionar o mesmo arquivo
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-just-dark">
        {label} {required ? <span className="text-just-accent">*</span> : null}
      </label>

      {value ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={value}
            alt={label}
            className="max-h-48 w-auto rounded-lg border border-just-border"
          />
          <div className="flex gap-2">
            <label
              htmlFor={inputId}
              className="cursor-pointer rounded-md border border-just-dark px-3 py-1.5 text-sm text-just-dark hover:bg-just-dark hover:text-white"
            >
              Substituir
            </label>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="rounded-md px-3 py-1.5 text-sm text-just-accent hover:bg-red-50"
            >
              Remover
            </button>
          </div>
        </div>
      ) : (
        <label
          htmlFor={inputId}
          className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-just-border text-sm text-gray-500 hover:border-just-dark hover:text-just-dark"
        >
          <span className="text-2xl leading-none">+</span>
          <span>Clique para enviar uma imagem</span>
        </label>
      )}

      <input
        id={inputId}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />
    </div>
  );
}
