import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import i18n from './index.js';
import en from './en.json';
import ru from './ru.json';

const keysOf = (node, prefix = '') =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'object' ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`]);

const sourceFiles = ['src/App.jsx', ...readdirSync('src/components')
  .filter(name => name.endsWith('.jsx') && !name.includes('.test.'))
  .map(name => join('src/components', name))];

describe('translations', () => {
  it('English and Russian have the same keys', () => {
    expect(keysOf(ru).sort()).toEqual(keysOf(en).sort());
  });

  it('every key used in the interface exists', () => {
    const known = new Set(keysOf(en));
    const used = sourceFiles.flatMap(file =>
      [...readFileSync(file, 'utf8').matchAll(/\bt\('([\w.]+)'/g)].map(match => match[1]));
    expect(used.length).toBeGreaterThan(50);
    expect(used.filter(key => !known.has(key))).toEqual([]);
  });

  it('remembers the chosen language', async () => {
    await i18n.changeLanguage('ru');
    expect(localStorage.getItem('lang')).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    await i18n.changeLanguage('en');
  });
});
