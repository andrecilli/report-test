import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchAttachmentBinary, ClickUpError } from './clickup.ts';

// Estes testes cobrem a validação de domínio do proxy de anexos.
// URLs não permitidas são rejeitadas ANTES de qualquer chamada de rede,
// então não exigem CLICKUP_API_KEY nem acesso externo.

test('fetchAttachmentBinary rejeita domínio externo (proxy aberto)', async () => {
  await assert.rejects(
    () => fetchAttachmentBinary('https://evil.com/imagem.png'),
    (e: unknown) => e instanceof ClickUpError && e.status === 400,
  );
});

test('fetchAttachmentBinary rejeita http (não-https) mesmo no domínio certo', async () => {
  await assert.rejects(
    () => fetchAttachmentBinary('http://clickup-attachments.com/x.png'),
    (e: unknown) => e instanceof ClickUpError && e.status === 400,
  );
});

test('fetchAttachmentBinary rejeita URL malformada', async () => {
  await assert.rejects(
    () => fetchAttachmentBinary('isto não é uma url'),
    (e: unknown) => e instanceof ClickUpError && e.status === 400,
  );
});

test('fetchAttachmentBinary rejeita domínio parecido (sufixo falso)', async () => {
  await assert.rejects(
    () => fetchAttachmentBinary('https://clickup-attachments.com.evil.com/x.png'),
    (e: unknown) => e instanceof ClickUpError && e.status === 400,
  );
});
