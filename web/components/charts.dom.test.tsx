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

it('numbers too small to read are hidden, and only those in narrow bars may turn', () => {
  const rows = [2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026].map((y) => row(y, 'yes'));
  draw(<YearChart rows={rows} />);
  const at = (clientWidth: number) => {
    act(() => last().onUpdate({}, { clientWidth, querySelector: () => null }));
    const { data, layout } = last();
    return { angles: data.map((bars: { textangle: unknown }) => bars.textangle), ...layout };
  };

  const desktop = at(894); // a screen of 1280 px
  expect(desktop.angles).toEqual([0, 0]);
  expect(desktop.uniformtext).toEqual({ mode: 'hide', minsize: 11 });

  const phone = at(246); // a screen of 320 px
  expect(phone.angles).toEqual(['auto', 'auto']);
  expect(phone.uniformtext).toEqual({ mode: 'hide', minsize: 10 });
  expect(phone.bargap).toBeLessThan(desktop.bargap);
});
