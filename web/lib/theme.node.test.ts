// Each deploy updates web/dsm-theme (spec §5) before it runs the tests, so these say when a new
// version of the theme no longer fits the site: the deploy stops, and the live site stays as it is.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import tokens from '../dsm-theme/nbdc/tokens.json';

const WEB = join(import.meta.dirname, '..');
const read = (...path: string[]) => readFileSync(join(WEB, ...path), 'utf8');

describe('the fonts of the first screen', () => {
  // The files for regular and bold text in English, as the CSS of the theme names them
  const families = [...new Set([tokens.fonts.base, tokens.fonts.headings])];
  const inTheme = families.flatMap((family) => {
    const slug = family.toLowerCase().replaceAll(' ', '-');
    const rules = read('dsm-theme', 'fonts', slug, `${slug}.css`).match(/@font-face \{[^}]*\}/g);
    return (rules ?? [])
      .filter((rule) => /font-style: normal;/.test(rule) && /U\+0000-00FF/.test(rule))
      .map((rule) => `fonts/${slug}/${rule.match(/url\(([^)]+)\)/)?.[1]}`);
  });

  it('are the ones that layout.tsx loads early', () => {
    const layout = read('app', 'layout.tsx');
    const early = [...layout.matchAll(/new URL\('\.\.\/dsm-theme\/(fonts\/[^']+)'/g)];
    expect(early.map((found) => found[1])).toEqual(inTheme);
    expect(inTheme).toHaveLength(2);
    expect(inTheme.filter((file) => !existsSync(join(WEB, 'dsm-theme', file)))).toEqual([]);
  });
});
