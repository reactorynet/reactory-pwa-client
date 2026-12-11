import { setAtPath } from '../components/Panels/PropertiesPanel';

describe('PropertiesPanel setAtPath', () => {
  afterEach(() => {
    delete (Object.prototype as any).polluted;
  });

  it('writes a nested value and creates missing objects', () => {
    const root: Record<string, unknown> = {};
    expect(setAtPath(root, ['a', 'b', 'c'], 1)).toBe(true);
    expect(root).toEqual({ a: { b: { c: 1 } } });
  });

  it('keeps sibling values on existing objects', () => {
    const root: Record<string, unknown> = { a: { keep: true } };
    setAtPath(root, ['a', 'b'], 'x');
    expect(root).toEqual({ a: { keep: true, b: 'x' } });
  });

  it.each([
    [['__proto__', 'polluted']],
    [['constructor', 'prototype', 'polluted']],
    [['a', '__proto__', 'polluted']],
    [['__proto__']],
  ])('refuses the unsafe path %j', (path) => {
    const root: Record<string, unknown> = {};
    expect(setAtPath(root, path, 'yes')).toBe(false);
    expect(({} as any).polluted).toBeUndefined();
  });
});
