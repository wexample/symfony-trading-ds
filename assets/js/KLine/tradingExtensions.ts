import { registerIndicator, registerOverlay, type KLineData } from 'klinecharts';

// What the trading design system adds to KLineCharts, registered once for
// every chart of the page (KLineMarketChart): tools drawn by the pointer and
// indicators computed from the bars, beside the library's own. Each is the
// library's extension point used as intended — `registerOverlay`, its points
// placed, its handles and its dragging the library's; `registerIndicator`,
// computed on the bars and drawn in its pane.

// `opacity` how solid its ground is, from 0 to 1: the zone's own, else its kind's.
export type ZoneExtend = { color: string; label?: string | null; opacity?: number | null; band?: boolean };

// A trade a provider marks (MarketChart): from its entry to its exit.
export const TRADE_SPAN_OVERLAY = 'tradeSpan';

// A zone a provider draws over the prices (MarketChart): between two prices,
// from a moment to another — a gap left, a block turned from, a sweep's wick.
export const CHART_ZONE_OVERLAY = 'chartZone';

// A straight line a provider draws over the prices (MarketChart): from a
// price at a moment to another at another — a trend line —, its label at its
// end.
export const CHART_SEGMENT_OVERLAY = 'chartSegment';

export type SegmentExtend = { color: string; label?: string | null };

// A moment the chart is cut at, dragged by the reader (MarketChart's
// `setBoundary`): before it, the ignored part, shaded.
export const BOUNDARY_OVERLAY = 'timeBoundary';

export type BoundaryExtend = { color: string; label?: string | null };

// How wide the band the boundary is taken by, in pixels.
export const BOUNDARY_GRIP = 14;

// A moment a page marks on the chart (MarketChart's `setMarks`) — a news, a
// decision —: a line the whole height of the pane, its title in a tag at its
// foot. Placed by the pointer (`placeMark`); dragged sideways and clicked by
// its tag alone, the line across the bars left to the chart under it.
export const CHART_MARK_OVERLAY = 'chartMark';

// The colour of its line; of its tag, the ground, the edge and the ink.
export type MarkColors = { line: string; ground: string; edge: string; ink: string };

export type MarkExtend = { colors: MarkColors; label?: string | null };

const MARK_COLORS: MarkColors = { line: '#888888', ground: '#333333', edge: '#555555', ink: '#bbbbbb' };

// How many characters of a mark's title are written on the chart.
const MARK_LABEL_LENGTH = 28;

// `zone` and `line` drawn unless set to false: a chart showing one of them alone.
export type TradeSpanExtend = { color: string; zone?: boolean; line?: boolean };

// A series a provider draws along the bars (MarketChart): its values by the
// bar's timestamp, in `extendData`; on the prices or in a pane of its own.
export const SERIES_INDICATOR = 'MARKET_SERIES';

export const SERIES_PRICE_INDICATOR = 'MARKET_SERIES_PRICE';

let registered = false;

export function registerTradingExtensions(): void {
  if (registered) {
    return;
  }
  registered = true;

  // A zone over the prices: two corners placed by the pointer, a ground of
  // its colour between them — a range, a level held, an area to watch —,
  // moved and resized by its corners as any of the library's drawings.
  registerOverlay<ZoneExtend>({
    name: 'tradingZone',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ overlay, coordinates }) => {
      if (coordinates.length < 2) {
        return [];
      }

      const [first, second] = coordinates;
      const color = overlay.extendData?.color ?? '#6366f1';
      const x = Math.min(first.x, second.x);
      const y = Math.min(first.y, second.y);
      const label = overlay.extendData?.label;

      return [
        {
          type: 'rect',
          attrs: { x, y, width: Math.abs(second.x - first.x), height: Math.abs(second.y - first.y) },
          styles: { style: 'stroke_fill', color: withAlpha(color, 0.16), borderColor: color, borderSize: 1 },
        },
        ...(label ? [{
          type: 'text',
          attrs: { x: x + 6, y: y + 6, text: label, baseline: 'top' },
          styles: { color, size: 12, backgroundColor: 'transparent' },
          ignoreEvent: true,
        }] : []),
      ];
    },
  });

  // A trade, from its entry to its exit — its two points, the orders
  // filled —: a ground of the colour of what it made over the time it was
  // held, between the two prices, and a dashed line from the one to the
  // other. Drawn, not handled: no handle, no drag, no pointer.
  registerOverlay<TradeSpanExtend>({
    name: TRADE_SPAN_OVERLAY,
    totalStep: 3,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, coordinates }) => {
      if (coordinates.length < 2) {
        return [];
      }

      const [entry, exit] = coordinates;
      const color = overlay.extendData?.color ?? '#6366f1';

      return [
        ...(overlay.extendData?.zone === false ? [] : [{
          type: 'rect',
          attrs: { x: Math.min(entry.x, exit.x), y: Math.min(entry.y, exit.y), width: Math.max(1, Math.abs(exit.x - entry.x)), height: Math.max(1, Math.abs(exit.y - entry.y)) },
          styles: { style: 'fill', color: withAlpha(color, 0.14) },
          ignoreEvent: true,
        }]),
        ...(overlay.extendData?.line === false ? [] : [{
          type: 'line',
          attrs: { coordinates: [entry, exit] },
          styles: { style: 'dashed', color, size: 1, dashedValue: [4, 3] },
          ignoreEvent: true,
        }]),
      ];
    },
  });

  // A zone a provider draws, its two corners — its start at its high, its
  // end at its low —: a light ground of its colour, no edge, its label in
  // its upper corner; a band the whole height of the prices' pane, its two
  // prices aside. Drawn, not handled: no handle, no drag, no pointer.
  registerOverlay<ZoneExtend>({
    name: CHART_ZONE_OVERLAY,
    totalStep: 3,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, coordinates, bounding }) => {
      if (coordinates.length < 2) {
        return [];
      }

      const [first, second] = coordinates;
      const color = overlay.extendData?.color ?? '#6366f1';
      const band = overlay.extendData?.band === true;
      const x = Math.min(first.x, second.x);
      const y = band ? 0 : Math.min(first.y, second.y);
      const height = band ? bounding.height : Math.max(1, Math.abs(second.y - first.y));
      const label = overlay.extendData?.label;

      return [
        {
          type: 'rect',
          attrs: { x, y, width: Math.max(2, Math.abs(second.x - first.x)), height },
          styles: { style: 'fill', color: withAlpha(color, overlay.extendData?.opacity ?? 0.14) },
          ignoreEvent: true,
        },
        ...(label ? [{
          type: 'text',
          attrs: { x: x + 3, y: y + 2, text: label, baseline: 'top' },
          styles: { color, size: 10, backgroundColor: 'transparent' },
          ignoreEvent: true,
        }] : []),
      ];
    },
  });

  // A straight line a provider draws, its two ends: in its colour, its
  // label just past its end. Drawn, not handled: no handle, no drag, no
  // pointer.
  registerOverlay<SegmentExtend>({
    name: CHART_SEGMENT_OVERLAY,
    totalStep: 3,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, coordinates }) => {
      if (coordinates.length < 2) {
        return [];
      }

      const [start, end] = coordinates;
      const color = overlay.extendData?.color ?? '#6366f1';
      const label = overlay.extendData?.label;

      return [
        {
          type: 'line',
          attrs: { coordinates: [start, end] },
          styles: { style: 'solid', color, size: 2 },
          ignoreEvent: true,
        },
        ...(label ? [{
          type: 'text',
          attrs: { x: end.x + 6, y: end.y, text: label, baseline: 'middle' },
          styles: { color, size: 10, backgroundColor: 'transparent' },
          ignoreEvent: true,
        }] : []),
      ];
    },
  });

  // A moment the chart is cut at: a line the whole height of the pane,
  // dragged left and right — by a band wider than it, easy to take, and no
  // handle of its own —, the part before it shaded in its colour — what is
  // left out of a calculation —, its label at its foot, clear of the legend
  // at the top. Its price means nothing: only its time is read.
  registerOverlay<BoundaryExtend>({
    name: BOUNDARY_OVERLAY,
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, coordinates, bounding }) => {
      if (coordinates.length < 1) {
        return [];
      }

      const x = coordinates[0].x;
      const color = overlay.extendData?.color ?? '#6366f1';
      const label = overlay.extendData?.label;

      return [
        {
          type: 'rect',
          attrs: { x: 0, y: 0, width: Math.max(0, x), height: bounding.height },
          styles: { style: 'fill', color: withAlpha(color, 0.08) },
          ignoreEvent: true,
        },
        {
          type: 'line',
          attrs: { coordinates: [{ x, y: 0 }, { x, y: bounding.height }] },
          styles: { style: 'solid', color, size: 2 },
        },
        // What the pointer takes it by: a band either side of the line.
        {
          type: 'rect',
          attrs: { x: x - BOUNDARY_GRIP / 2, y: 0, width: BOUNDARY_GRIP, height: bounding.height },
          styles: { style: 'fill', color: 'rgba(0, 0, 0, 0)' },
        },
        ...(label ? [{
          type: 'text',
          attrs: { x: x + 6, y: bounding.height - 6, text: label, baseline: 'bottom' },
          styles: { color, size: 12, backgroundColor: 'transparent' },
          ignoreEvent: true,
        }] : []),
      ];
    },
  });

  // A moment marked: a dashed line the whole height of the pane, which takes
  // nothing of the pointer — the chart is moved through it, the bars read
  // under it —; its title in a tag at its foot — clear of the legend, which
  // grows with the indicators at the top —, what it is dragged and clicked by.
  registerOverlay<MarkExtend>({
    name: CHART_MARK_OVERLAY,
    totalStep: 2,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ overlay, coordinates, bounding }) => {
      if (coordinates.length < 1) {
        return [];
      }

      const x = coordinates[0].x;
      const { line, ground, edge, ink } = overlay.extendData?.colors ?? MARK_COLORS;
      const label = overlay.extendData?.label ?? '';
      const text = label.length > MARK_LABEL_LENGTH ? `${label.slice(0, MARK_LABEL_LENGTH - 1)}…` : label;

      return [
        {
          type: 'line',
          attrs: { coordinates: [{ x, y: 0 }, { x, y: bounding.height }] },
          styles: { style: 'dashed', dashedValue: [4, 3], color: line, size: 1 },
          ignoreEvent: true,
        },
        ...(text ? [{
          type: 'text',
          attrs: { x: x + 4, y: bounding.height - 4, text, baseline: 'bottom' },
          styles: { style: 'stroke_fill', color: ink, size: 11, backgroundColor: ground, borderColor: edge, borderSize: 1, borderRadius: 3, paddingLeft: 4, paddingRight: 4, paddingTop: 2, paddingBottom: 2 },
        }] : []),
      ];
    },
  });

  // A provider's series: no computation, its values read by timestamp.
  [[SERIES_INDICATOR, 'normal'], [SERIES_PRICE_INDICATOR, 'price']].forEach(([name, series]) => {
    registerIndicator<{ value?: number }, number, Record<number, number>>({
      name,
      series: series as 'normal' | 'price',
      precision: 2,
      figures: [{ key: 'value', title: '', type: 'line' }],
      calc: (dataList: KLineData[], indicator) => dataList.map((bar) => {
        const value = indicator.extendData?.[bar.timestamp];

        return value === undefined ? {} : { value };
      }),
    });
  });

  // Donchian channel, on the prices: the highest high and the lowest low of
  // the last N bars, and their middle.
  registerIndicator<{ upper?: number; middle?: number; lower?: number }, number>({
    name: 'DONCHIAN',
    shortName: 'Donchian',
    series: 'price',
    precision: 2,
    calcParams: [20],
    figures: [
      { key: 'upper', title: 'H: ', type: 'line' },
      { key: 'middle', title: 'M: ', type: 'line' },
      { key: 'lower', title: 'L: ', type: 'line' },
    ],
    calc: (dataList: KLineData[], indicator) => {
      const period = indicator.calcParams[0] ?? 20;

      return dataList.map((_, index) => {
        if (index < period - 1) {
          return {};
        }
        const window = dataList.slice(index - period + 1, index + 1);
        const upper = Math.max(...window.map((bar) => bar.high));
        const lower = Math.min(...window.map((bar) => bar.low));

        return { upper, lower, middle: (upper + lower) / 2 };
      });
    },
  });

  // How far the close stands from its average, in percent, in a pane of its
  // own: above zero stretched up, below stretched down.
  registerIndicator<{ distance?: number }, number>({
    name: 'MA_DISTANCE',
    shortName: 'Dist. MA',
    series: 'normal',
    precision: 2,
    calcParams: [20],
    figures: [{ key: 'distance', title: '%: ', type: 'bar', baseValue: 0 }],
    calc: (dataList: KLineData[], indicator) => {
      const period = indicator.calcParams[0] ?? 20;
      let sum = 0;

      return dataList.map((bar, index) => {
        sum += bar.close;
        if (index >= period) {
          sum -= dataList[index - period].close;
        }

        return index >= period - 1 ? { distance: (bar.close / (sum / period) - 1) * 100 } : {};
      });
    },
  });
}

// A colour of the design system, read as `rgb()` or `#hex`, at an opacity.
export function withAlpha(color: string, alpha: number): string {
  const rgb = color.match(/rgba?\(([^)]+)\)/);

  if (rgb) {
    const [r, g, b] = rgb[1].split(/[ ,/]+/).filter(Boolean);

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  return color.startsWith('#') && color.length === 7
    ? `${color}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`
    : color;
}
