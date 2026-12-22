import { describe, expect, it } from 'vitest';
import { endpointOf, namedFiles, parseBundle } from './bundle';

describe('bundle', () => {
  it('saves only the files of hills and styles', () => {
    expect(endpointOf('styles/tatra.json')?.url).toBe('__pack/style?id=tatra');
    expect(endpointOf('hills/pack/zakopane.json')?.url).toBe('__pack/save?id=zakopane');
    for (const bad of ['../x.svg', 'sw.js', 'hills/pack/index.json', 'styles/index.json', 'palettes/light.json', 'assets/png/../a.png']) expect(endpointOf(bad)).toBeNull();
  });
  it('finds the files a hill mentions', () => {
    const found = namedFiles({ profile: 'profiles/a.svg', vector: { files: { x: 'a-sky.svg' } }, name: 'A' });
    expect([...found.keys()]).toEqual(['profiles/a.svg', 'a-sky.svg']);
  });
  it('refuses scripts and foreign paths', () => {
    const make = (path: string, text: string): string => JSON.stringify({ sjw: 1, kind: 'style', id: 'a', files: { [path]: { text } } });
    expect(() => parseBundle(make('assets/sprites/a.svg', '<svg onload="x()"/>'))).toThrow();
    expect(() => parseBundle(make('index.html', ''))).toThrow();
    expect(parseBundle(make('assets/sprites/a.svg', '<svg/>')).id).toBe('a');
  });
});
