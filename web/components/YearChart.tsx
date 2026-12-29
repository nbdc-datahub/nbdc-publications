'use client';

import { useState } from 'react';
import type { PubRow } from '../lib/data';
import { yearCounts } from '../lib/filter';
import { hidePlotGraphicsFromAt } from '../lib/plot-a11y';
import { useChartColors } from '../lib/use-chart-colors';
import { ChartCard, MODEBAR_STYLE, PLOT_CONFIG, Plot, pageFont } from './ChartCard';

// Plotly shrinks the counts until each one fits into its bar. A count that would be smaller than this
// is hidden instead; the hover text and the summary have it. After a zoom into the bars, Plotly
// looks again. (A function, because Plotly's types don't know `uniformtext`.)
const readable = (minsize: number) => ({ uniformtext: { mode: 'hide', minsize } });

export function YearChart({ rows }: { rows: readonly PubRow[] }) {
  const colors = useChartColors();
  const counts = yearCounts(rows);
  const years = counts.map((c) => String(c.year));
  const max = Math.max(1, ...counts.map((c) => c.total));

  // A count of three digits needs a bar of 30 px to stand upright at 11 px (in Firefox, which
  // measures text wider than Chrome and Safari). When a year has less than 38 px, 30 for the bar and
  // 8 for the gap, the counts may turn, and the bars get more of the space. In Chrome and Safari,
  // that is just enough for nine years at 320 px. With more years, that screen shows the totals only.
  // The state is not the width itself, or each change of the window would draw the chart again.
  const [narrow, setNarrow] = useState(false);
  const onDraw = (_figure: unknown, graphDiv: Readonly<HTMLElement>) => {
    hidePlotGraphicsFromAt(graphDiv);
    setNarrow((graphDiv.clientWidth - 72) / counts.length < 38); // 72: the two margins
  };

  const summary = counts.length
    ? `Publications by year: ${counts
        .map(
          (c) =>
            `${c.year}, ${c.total} total (${c.yes} with a study member author, ${c.no} without)`,
        )
        .join('; ')}.`
    : 'No publications match the current filters.';

  // Each segment names its label ink, so the counts inside the bars keep 4.5:1 on the bar color
  // (Plotly's automatic pick falls short on the dark-mode teal). The fills are solid: with a
  // pattern, Plotly leaves out the bar's color, and the counts would stand on the pattern's lines.
  // The two fills have 3:1 to each other, so they also differ without color. The gray one is pale
  // on the page, so its bars have a line. The teal ones have it in their own color, or they would be
  // narrower: half of a line is outside the bar. `theme.node.test.ts` checks all of these colors.
  const segment = (key: 'yes' | 'no', name: string, color: string, line: string, ink: string) => ({
    type: 'bar' as const,
    name,
    x: years,
    // Not 0: Plotly draws a bar of height 0 when it has a line
    y: counts.map((c) => c[key] || null),
    text: counts.map((c) => String(c[key] || '')),
    textposition: 'inside' as const,
    textangle: narrow ? ('auto' as const) : 0,
    insidetextanchor: 'middle' as const,
    insidetextfont: { color: ink },
    hovertemplate: `%{x}: %{y} ${name}<extra></extra>`,
    marker: { color, line: { color: line, width: 1 } },
  });

  return (
    <ChartCard title="Publications by Year" summary={summary} empty={counts.length === 0}>
      <Plot
        data={[
          segment('yes', 'Study member author', colors.accent, colors.accent, colors.onAccent),
          segment(
            'no',
            'No study member author',
            colors.unselected,
            colors.muted,
            colors.foreground,
          ),
        ]}
        layout={{
          height: 400,
          // A zoom, and what the legend hides, stay until other years are shown
          uirevision: years.join(),
          barmode: 'stack',
          bargap: narrow ? 0.08 : 0.2,
          ...readable(narrow ? 10 : 11),
          // t leaves a band so the hover mode bar never covers a bar total.
          margin: { l: 56, r: narrow ? 4 : 16, t: 34, b: 44 },
          paper_bgcolor: 'rgba(0,0,0,0)',
          plot_bgcolor: 'rgba(0,0,0,0)',
          font: { color: colors.foreground, size: 13, family: pageFont() },
          xaxis: { title: { text: 'Publication Year' }, type: 'category' },
          yaxis: {
            title: { text: 'Number of Publications' },
            range: [0, max * 1.16],
            gridcolor: colors.grid,
            zerolinecolor: colors.grid,
          },
          // The bold per-year total sits above each stacked bar. On a category axis an
          // annotation's x is a category INDEX, not the label — passing "2018" is read as the
          // number 2018 and stretches the axis until every bar collapses into a sliver.
          annotations: counts.map((c, i) => ({
            x: i,
            y: c.total,
            text: `<b>${c.total}</b>`,
            showarrow: false,
            yshift: 12,
            // In narrow bars, small enough to stay off the bars beside it
            font: { color: colors.foreground, size: narrow ? 11 : 13 },
          })),
          legend: { orientation: 'h', y: -0.22, x: 0.5, xanchor: 'center' },
          modebar: MODEBAR_STYLE(colors),
        }}
        config={PLOT_CONFIG}
        style={{ width: '100%', height: '400px' }}
        useResizeHandler
        onInitialized={onDraw}
        onUpdate={onDraw}
      />
    </ChartCard>
  );
}
