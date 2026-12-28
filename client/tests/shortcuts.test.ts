import { expect, test } from 'vitest';
import { getPageStep, getPlainKey, isFindShortcut } from '../src/reader/shortcuts';

const press = (key: string, modifiers = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...modifiers,
});

test('un atajo de una letra no distingue mayúsculas ni acepta modificadores', () => {
  expect(getPlainKey(press('b'))).toBe('b');
  expect(getPlainKey(press('B', { shiftKey: true }))).toBe('b');
  // En casi todos los teclados se escribe con Mayús.
  expect(getPlainKey(press('?', { shiftKey: true }))).toBe('?');
  expect(getPlainKey(press('b', { ctrlKey: true }))).toBeNull();
  expect(getPlainKey(press('b', { altKey: true }))).toBeNull();
  expect(getPlainKey(press('b', { metaKey: true }))).toBeNull();
  expect(getPlainKey(press('Backspace'))).toBeNull();
});

test('reconoce Ctrl+F y Cmd+F', () => {
  expect(isFindShortcut(press('f', { ctrlKey: true }))).toBe(true);
  expect(isFindShortcut(press('F', { metaKey: true }))).toBe(true);
  expect(isFindShortcut(press('f'))).toBe(false);
  expect(isFindShortcut(press('f', { ctrlKey: true, shiftKey: true }))).toBe(false);
});

test('las flechas pasan de página solo sin modificadores', () => {
  expect(getPageStep(press('ArrowRight'))).toBe(1);
  expect(getPageStep(press('ArrowLeft'))).toBe(-1);
  expect(getPageStep(press('ArrowDown'))).toBeNull();
  expect(getPageStep(press('b'))).toBeNull();
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey', 'shiftKey']) {
    expect(getPageStep(press('ArrowLeft', { [modifier]: true }))).toBeNull();
  }
});
