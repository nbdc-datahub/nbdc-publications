// Each deploy updates web/dsm-theme (spec §5) before it runs the tests, so these say when a new
// version of the theme no longer fits the site: the deploy stops, and the live site stays as it is.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { preload } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import RootLayout from '../app/layout';
import tokens from '../dsm-theme/nbdc/tokens.json';

vi.mock('react-dom', async (original) => ({ ...(await original<object>()), preload: vi.fn() }));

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
      .filter((rule) => /font-weight: (400|700);/.test(rule))
      .map((rule) => join(WEB, 'dsm-theme', 'fonts', slug, `${rule.match(/url\(([^)]+)\)/)?.[1]}`));
  });

  it('are the ones that the page loads early', () => {
    RootLayout({ children: null });
    const early = vi.mocked(preload).mock.calls;
    expect(early.map(([file]) => file).sort()).toEqual(
      inTheme.map((file) => pathToFileURL(file).href).sort(),
    );
    // without `crossOrigin`, a browser loads a font a second time for the CSS
    for (const [, options] of early) {
      expect(options).toEqual({ as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' });
    }
    expect(inTheme).toHaveLength(2);
    expect(inTheme.filter((file) => !existsSync(file))).toEqual([]);
  });
});

// ── Colors ───────────────────────────────────────────────────────────────────────────────

type Mode = 'light' | 'dark';
/** Red, green, blue (0 to 255) and opacity (0 to 1). */
type Color = [number, number, number, number];

const site = read('app', 'globals.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** `top` painted over an opaque color. */
function over(top: Color, below: Color): Color {
  const mix = (i: 0 | 1 | 2) => top[i] * top[3] + below[i] * (1 - top[3]);
  return [mix(0), mix(1), mix(2), 1];
}

/** The color that a CSS value, or a name of globals.css, gives in a mode. */
function colorOf(value: string, mode: Mode): Color {
  const name = value.match(/^(?:var\()?--([\w-]+)\)?$/)?.[1];
  if (name?.startsWith('dsm-')) {
    return colorOf((tokens[mode] as Record<string, string>)[name.slice(4)] ?? `no ${name}`, mode);
  }
  if (name) {
    // the value for both modes, then the one for dark mode, if it has its own
    const values = [...site.matchAll(new RegExp(`^\\s*--${name}:\\s*([^;]+);`, 'gm'))];
    return colorOf((mode === 'dark' && values[1]?.[1]) || (values[0]?.[1] ?? `no ${name}`), mode);
  }
  const hex = value.match(/^#(..)(..)(..)$/)?.slice(1);
  const rgba = value.match(/^rgba\((.+), (.+), (.+), (.+)\)$/)?.slice(1);
  const parts = hex ? [...hex.map((part) => Number.parseInt(part, 16)), 1] : rgba?.map(Number);
  if (!parts || parts.some(Number.isNaN)) throw new Error(`Not a color: "${value}"`);
  return parts as Color;
}

/** The contrast of WCAG between two opaque colors, from 1 to 21. */
function contrast(a: Color, b: Color): number {
  const luminance = ([red, green, blue]: Color) => {
    const linear = (part: number) =>
      part <= 0.04045 * 255 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4;
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  };
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

// The colors that this site puts on each other, by their names in globals.css. A background is a
// list, from the page up. When you use a new pair, add it here.
const PAGE = ['--background']; // and the cards
const NAVBAR = ['--nav'];
const HOVERED = ['--nav', '--tint-hover'];
const BANNER = ['--background', '--tint'];
const TABLE_HEAD = ['--subtle'];
const SELECTED_ROW = ['--background', '--tint'];

type Pair = [what: string, color: string, background: string[]];

const TEXT: Pair[] = [
  ['text', '--foreground', PAGE],
  ['a heading', '--headings', PAGE],
  ['muted text', '--muted', PAGE],
  ['a link or a brand word', '--link', PAGE],
  ['the site name', '--headings', NAVBAR],
  ['the dot in the site name', '--link', NAVBAR],
  ['a navbar link', '--nav-text', NAVBAR],
  ['a navbar link under the mouse', '--nav-text', HOVERED],
  ['the mode button', '--foreground', NAVBAR],
  ['the mode button under the mouse', '--foreground', HOVERED],
  ['the study banner', '--foreground', BANNER],
  ['the table head', '--headings', TABLE_HEAD],
  ['an arrow in the table head', '--muted', TABLE_HEAD],
  ['text in a selected row', '--foreground', SELECTED_ROW],
  ['a link in a selected row', '--link', SELECTED_ROW],
  ['a button, and a number in a teal bar', '--on-accent', ['--accent']],
  ['a number in a gray bar', '--foreground', ['--chart-unselected']],
];

const NOT_TEXT: Pair[] = [
  ['the focus ring on the page', '--link', PAGE],
  ['the focus ring in the navbar', '--link', NAVBAR],
  ['the focus ring in the table head', '--link', TABLE_HEAD],
  ['the focus ring in a selected row', '--link', SELECTED_ROW],
  ['the border of an input', '--muted', PAGE],
  ['a bar, a checkbox and the slider', '--accent', PAGE],
  ['a checkbox in a selected row', '--accent', SELECTED_ROW],
  ['the line around a gray bar', '--muted', PAGE],
  ['a gray bar beside a teal one', '--chart-unselected', ['--accent']],
];

describe.each(['light', 'dark'] as const)('the colors in %s mode', (mode) => {
  const ratio = (color: string, background: string[]) =>
    contrast(
      colorOf(color, mode),
      background.map((layer) => colorOf(layer, mode)).reduce((below, top) => over(top, below)),
    );

  it.each(TEXT)('%s has 4.5:1', (_what, color, background) => {
    expect(ratio(color, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(NOT_TEXT)('%s has 3:1', (_what, color, background) => {
    expect(ratio(color, background)).toBeGreaterThanOrEqual(3);
  });

  it('a button under the mouse has 4.5:1', () => {
    const hover = site.match(/\.btn-primary:hover[^{]*\{[^}]*filter: brightness\(([\d.]+)\);/);
    // the filter changes the button's text as well as its fill
    const [text, fill] = ['--on-accent', '--accent'].map((name) => {
      const [red, green, blue] = colorOf(name, mode).map((part) => part * Number(hover?.[1]));
      return [red, green, blue].map((part) => Math.min(255, part as number)).concat(1) as Color;
    }) as [Color, Color];
    expect(contrast(text, fill)).toBeGreaterThanOrEqual(4.5);
  });
});

// The pairs above are only true for solid colors. Two lights behind the page once took muted text
// down to 4.4:1, on a phone and in one corner only.
it('has no gradient', () => {
  expect(site).not.toMatch(/gradient\(/);
});

// With a pattern, Plotly leaves out the color of a bar, so a number in it stood on the lines of the
// pattern: 1.6:1 in dark mode.
it.each(['DomainChart.tsx', 'YearChart.tsx'])('%s has no pattern', (file) => {
  expect(read('components', file)).not.toMatch(/pattern:/);
});
