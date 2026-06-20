import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  msToHHMMSS,
  formatDateBR,
  dateByExtenso,
  dateToTimestamp,
  extrairExtensao,
  calcIPA,
  tsToDateBR,
} from './utils.ts';

test('msToHHMMSS', () => {
  assert.equal(msToHHMMSS(0), '00:00:00');
  assert.equal(msToHHMMSS(3661000), '01:01:01'); // 1h 1m 1s
  assert.equal(msToHHMMSS(90000000), '25:00:00'); // passa de 24h
  assert.equal(msToHHMMSS(59000), '00:00:59');
  assert.equal(msToHHMMSS(-100), '00:00:00'); // valor inválido → zero
  assert.equal(msToHHMMSS(NaN), '00:00:00');
});

test('formatDateBR', () => {
  assert.equal(formatDateBR('2026-06-17'), '17/06/2026');
  assert.equal(formatDateBR('2026-01-01'), '01/01/2026');
  assert.equal(formatDateBR(''), '');
  assert.equal(formatDateBR('17/06/2026'), ''); // formato inválido
  assert.equal(formatDateBR('2026-6-7'), ''); // sem zero-padding → inválido
});

test('dateByExtenso', () => {
  assert.equal(dateByExtenso('2026-06-17'), '17 de Junho de 2026');
  assert.equal(dateByExtenso('2026-01-05'), '5 de Janeiro de 2026');
  assert.equal(dateByExtenso('2026-12-31'), '31 de Dezembro de 2026');
  assert.equal(dateByExtenso(''), '');
  assert.equal(dateByExtenso('2026-13-01'), ''); // mês inválido
});

test('dateToTimestamp (UTC, determinístico)', () => {
  // 2026-06-17 00:00:00 UTC
  assert.equal(dateToTimestamp('2026-06-17'), Date.UTC(2026, 5, 17));
  // fim do dia
  assert.equal(
    dateToTimestamp('2026-06-17', true),
    Date.UTC(2026, 5, 17) + (24 * 60 * 60 * 1000 - 1),
  );
  assert.ok(Number.isNaN(dateToTimestamp('invalido')));
});

test('extrairExtensao', () => {
  assert.equal(extrairExtensao('foto.png'), 'png');
  assert.equal(extrairExtensao('Captura.PNG'), 'png'); // minúscula
  assert.equal(extrairExtensao('arquivo.tar.gz'), 'gz'); // última extensão
  assert.equal(
    extrairExtensao('https://clickup-attachments.com/abc/imagem.jpeg?sig=xyz'),
    'jpeg',
  ); // ignora query string
  assert.equal(extrairExtensao('semextensao'), '');
  assert.equal(extrairExtensao('.gitignore'), ''); // dotfile não conta
  assert.equal(extrairExtensao(''), '');
});

test('tsToDateBR', () => {
  // 2023-12-21 00:00:00 UTC
  const ts = Date.UTC(2023, 11, 21);
  assert.equal(tsToDateBR(ts), '21/12/2023');
  assert.equal(tsToDateBR(String(ts)), '21/12/2023'); // string ms
  assert.equal(tsToDateBR(undefined), '');
  assert.equal(tsToDateBR(null), '');
  assert.equal(tsToDateBR(''), '');
  assert.equal(tsToDateBR('abc'), '');
});

test('calcIPA', () => {
  assert.equal(calcIPA(10, 10), 100);
  assert.equal(calcIPA(8, 6), 75);
  assert.equal(calcIPA(3, 1), 33); // arredonda 33.33
  assert.equal(calcIPA(0, 5), 0); // divisão por zero → 0
});
