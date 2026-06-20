'use client';

/** Lê um File de imagem e retorna uma data URL base64 (client-side). */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

/** Converte vários arquivos em data URLs (ignora os que falharem). */
export async function filesToDataUrls(files: FileList | File[]): Promise<string[]> {
  const arr = Array.from(files);
  const results = await Promise.allSettled(arr.map(fileToDataUrl));
  return results
    .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
    .map((r) => r.value);
}
