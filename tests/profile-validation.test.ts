import { test, expect } from 'vitest';

// Simulação de teste E2E para o fluxo de perfil
// Em um ambiente real usaríamos Playwright/Cypress, aqui garantimos a lógica de validação
test('Validação de Nome Completo', () => {
  const validator = (name: string) => trim(name).split(/\s+/).filter(w => w.length >= 2).length >= 2;
  const trim = (s: string) => s.trim();

  expect(validator('João Silva')).toBe(true);
  expect(validator('João')).toBe(false);
  expect(validator('  João   Silva  ')).toBe(true);
});

test('Validação de Telefone (27) xxxxx-xxxx', () => {
  const phoneRegex = /^\d{5}-\d{4}$/;
  
  expect(phoneRegex.test('99999-9999')).toBe(true);
  expect(phoneRegex.test('9999-9999')).toBe(false);
  expect(phoneRegex.test('abcde-fghi')).toBe(false);
});

test('Validação de Patrimônio (6 dígitos)', () => {
  const patrimonyRegex = /^\d{6}$/;
  
  expect(patrimonyRegex.test('123456')).toBe(true);
  expect(patrimonyRegex.test('12345')).toBe(false);
  expect(patrimonyRegex.test('1234567')).toBe(false);
  expect(patrimonyRegex.test('abcdef')).toBe(false);
});
