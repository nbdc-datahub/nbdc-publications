// What the two charts hand to Plotly. Plotly itself needs a real browser, so it isn't drawn here.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, expect, it, vi } from 'vitest';
import type { PubRow } from '../lib/data';
import { DomainChart } from './DomainChart';
import { YearChart } from './YearChart';

// biome-ignore lint/suspicious/noExplicitAny: the props of an untyped component
const drawn = vi.hoisted(() => [] as any[]);

vi.mock('./ChartCard', async (original) => ({
  ...(await original<object>()),
  Plot: (props: object) => {
    drawn.push(props);
    return null;
  },
}));

const row = (year: number, member: 'yes' | 'no', mask = 1) =>
  ({ year, member, mask }) as unknown as PubRow;

function draw(chart: React.ReactNode) {
  act(() => createRoot(document.createElement('div')).render(chart));
}

const last = () => drawn[drawn.length - 1];

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  drawn.length = 0;
});

// Plotly draws a bar of height 0 when it has a line: a gray line where there is nothing to count.
it('a year without publications of one kind has no bar for it', () => {
  draw(<YearChart rows={[row(2020, 'yes'), row(2021, 'no'), row(2022, 'yes')]} />);
  const [yes, no] = last().data;
  expect(yes.y).toEqual([1, null, 1]);
  expect(no.y).toEqual([null, 1, null]);
  expect([yes.x, no.x]).toEqual([yes.x, yes.x]); // the years stay, also the ones without a bar
});

it('a domain without publications has no bar', () => {
  draw(<DomainChart rows={[row(2020, 'yes', 0b101)]} selectedMask={0b10} />);
  expect(last().data[0].x).toEqual([1, 1]);
});

// Half of a bar's line is outside the bar: without one, a teal bar is narrower than a gray one.
it('teal bars have a line of their own color, as wide as the line of the gray ones', () => {
  draw(<YearChart rows={[row(2020, 'yes'), row(2020, 'no')]} />);
  const [yes, no] = last().data;
  expect(yes.marker.line).toEqual({ color: yes.marker.color, width: no.marker.line.width });
  expect(no.marker.line.color).not.toBe(no.marker.color);

  draw(<DomainChart rows={[row(2020, 'yes', 0b11)]} selectedMask={0b10} />);
  const { color, line } = last().data[0].marker;
  const teal = color.indexOf(yes.marker.color);
  expect(line.color[teal]).toBe(color[teal]);
  expect(line.color[1 - teal]).not.toBe(color[1 - teal]);
  expect(line.width).toBe(no.marker.line.width);
});

const NINE_YEARS = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => row(y, 'yes'));

/** The chart gets another width, as after a change of the window. */
function at(clientWidth: number) {
  act(() => last().onUpdate({}, { clientWidth, querySelector: () => null }));
  const { data, layout } = last();
  return { angles: data.map((bars: { textangle: unknown }) => bars.textangle), ...layout };
}

it('another width draws the chart again only when its form changes', () => {
  draw(<YearChart rows={NINE_YEARS} />);
  at(894);
  const times = drawn.length;
  at(814);
  at(714);
  expect(drawn.length).toBe(times);

  at(246); // the narrow form
  expect(drawn.length).toBe(times + 1);
  at(286);
  expect(drawn.length).toBe(times + 1);
});

// Plotly keeps a zoom and what the legend hides as long as `uirevision` stays the same.
it('a zoom stays when the form changes, and goes when the years change', () => {
  draw(<YearChart rows={NINE_YEARS} />);
  const wide = at(894).uirevision;
  expect(wide).toBeTruthy();
  expect(at(246).uirevision).toBe(wide);

  draw(<YearChart rows={NINE_YEARS.slice(1)} />);
  expect(last().layout.uirevision).not.toBe(wide);
});

it('numbers too small to read are hidden, and only those in narrow bars may turn', () => {
  draw(<YearChart rows={NINE_YEARS} />);

  const desktop = at(894); // a screen of 1280 px
  expect(desktop.angles).toEqual([0, 0]);
  expect(desktop.uniformtext).toEqual({ mode: 'hide', minsize: 11 });

  const phone = at(246); // a screen of 320 px
  expect(phone.angles).toEqual(['auto', 'auto']);
  expect(phone.uniformtext).toEqual({ mode: 'hide', minsize: 10 });
  expect(phone.bargap).toBeLessThan(desktop.bargap);
});
