import { dispose, init, type Chart, type DeepPartial, type KLineData, type Period, type Styles } from 'klinecharts';
import { readMarketChartLayers, type Layers, type MarketChartSource } from './MarketChartLayers';
import { registerTradingExtensions, withAlpha } from '../KLine/tradingExtensions';

// A market chart drawn by KLineCharts (Apache 2.0) — the trial of a second
// library beside MarketChart (Lightweight Charts), the same layers read the
// same way (MarketChartLayers) and the same face to the twins: `start`,
// `refresh`, `redraw`, `destroy`, `api`. What it adds is what a trading
// screen draws by hand: tools placed with the pointer (`draw`), their
// handles and dragging the library's, and indicators switched on and off
// (`indicator`) — the library's own, and the design system's
// (tradingExtensions).
//
// Drawn: the candles and the trades marked on them. The series a provider
// draws along — a portfolio's worth — are Lightweight Charts' alone for now.

// The drawings of the reader, one group: cleared together.
const DRAWINGS = 'drawings';

const MARKERS = 'markers';

// What a timeframe is to the library.
const PERIODS: Record<string, Period> = {
  '1m': { type: 'minute', span: 1 },
  '5m': { type: 'minute', span: 5 },
  '15m': { type: 'minute', span: 15 },
  '1h': { type: 'hour', span: 1 },
  '4h': { type: 'hour', span: 4 },
  '1d': { type: 'day', span: 1 },
  '1w': { type: 'week', span: 1 },
};

type Theme = { text: string; line: string; accent: string; up: string; down: string; font: string };

export default class KLineMarketChart {
  private chart: Chart | null = null;
  private layers: Layers = { candles: [], markers: [], series: [] };

  constructor(
    private readonly el: HTMLElement,
    private readonly app: any,
    private readonly options: MarketChartSource,
    private readonly words: Record<'buy' | 'sell', string> = { buy: 'Buy', sell: 'Sell' },
  ) {}

  get api(): Chart | null {
    return this.chart;
  }

  async start(options: { wheel?: boolean } = {}): Promise<void> {
    const canvas = this.el.querySelector<HTMLElement>('.market-chart--canvas');

    if (!canvas) {
      return;
    }

    registerTradingExtensions();
    this.chart = init(canvas, { styles: this.styles() });
    // A chart among others leaves the wheel to the page; one filling it zooms.
    this.chart?.setZoomEnabled(options.wheel ?? false);

    await this.read();
    this.feed();
  }

  async refresh(): Promise<void> {
    await this.read();
    this.chart?.resetData();
  }

  redraw(): void {
    this.chart?.setStyles(this.styles());
  }

  destroy(): void {
    if (this.chart) {
      dispose(this.chart);
    }
    this.chart = null;
  }

  // A tool placed with the pointer: the library's (`segment`,
  // `horizontalStraightLine`, `fibonacciLine`…) or the design system's
  // (`tradingZone`). Drawn in the accent.
  draw(tool: string): void {
    const theme = this.theme();

    this.chart?.createOverlay({
      name: tool,
      groupId: DRAWINGS,
      extendData: { color: theme.accent },
      styles: { line: { color: theme.accent }, polygon: { color: withAlpha(theme.accent, 0.16), borderColor: theme.accent } },
    });
  }

  clearDrawings(): void {
    this.chart?.removeOverlay({ groupId: DRAWINGS });
  }

  // An indicator on or off: on the prices when it reads as one (`MA`,
  // `BOLL`, `DONCHIAN`), else in a pane of its own (`VOL`, `MACD`,
  // `MA_DISTANCE`). Says whether it is on now.
  indicator(name: string, onPrices: boolean): boolean {
    if (!this.chart) {
      return false;
    }

    const shown = this.chart.getIndicators({ name }).length > 0;

    if (shown) {
      this.chart.removeIndicator({ name });

      return false;
    }

    this.chart.createIndicator(onPrices ? { name, paneId: 'candle_pane' } : name, onPrices);

    return true;
  }

  private async read(): Promise<void> {
    this.layers = await readMarketChartLayers(this.app, this.options);
  }

  private feed(): void {
    const empty = this.el.querySelector<HTMLElement>('.market-chart--empty');
    const canvas = this.el.querySelector<HTMLElement>('.market-chart--canvas');
    const nothing = this.layers.candles.length === 0;

    if (empty && canvas) {
      empty.hidden = !nothing;
      canvas.hidden = nothing;
    }

    if (!this.chart || nothing) {
      return;
    }

    this.chart.setSymbol({ ticker: this.options.scope ?? this.options.source, pricePrecision: precisionOf(this.layers.candles.map((candle) => candle.close)) });
    this.chart.setPeriod(PERIODS[this.options.timeframe ?? ''] ?? periodOf(this.layers.candles));
    this.chart.setDataLoader({
      // The whole history at once: the api serves a period, not pages of it.
      getBars: ({ type, callback }) => {
        callback(type === 'init' ? this.bars() : [], false);
        if (type === 'init') {
          this.mark();
        }
      },
    });
  }

  private bars(): KLineData[] {
    return this.layers.candles.map((candle) => ({
      timestamp: candle.time * 1000,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume ?? undefined,
    }));
  }

  // The trades, each an annotation on its bar, worded by its side or label.
  private mark(): void {
    this.chart?.removeOverlay({ groupId: MARKERS });
    this.layers.markers.forEach((marker) => this.chart?.createOverlay({
      name: 'simpleAnnotation',
      groupId: MARKERS,
      lock: true,
      points: [{ timestamp: marker.time * 1000, value: marker.price }],
      extendData: marker.label ?? this.words[marker.side],
    }));
  }

  private theme(): Theme {
    const style = getComputedStyle(this.el);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;

    return {
      text: read('--text-color-muted', '#888888'),
      line: read('--border-color-discreet', '#333333'),
      accent: read('--accent-9', '#6366f1'),
      up: read('--success-9', '#22c55e'),
      down: read('--error-9', '#ef4444'),
      font: read('--font-family-base', 'sans-serif'),
    };
  }

  // The roles of the design system, as the library names its colours.
  private styles(): DeepPartial<Styles> {
    const theme = this.theme();
    const axis = { axisLine: { color: theme.line }, tickLine: { color: theme.line }, tickText: { color: theme.text, family: theme.font } };

    return {
      grid: { horizontal: { color: theme.line }, vertical: { color: theme.line } },
      candle: {
        bar: {
          upColor: theme.up,
          downColor: theme.down,
          noChangeColor: theme.text,
          upBorderColor: theme.up,
          downBorderColor: theme.down,
          noChangeBorderColor: theme.text,
          upWickColor: theme.up,
          downWickColor: theme.down,
          noChangeWickColor: theme.text,
        },
        priceMark: { last: { upColor: theme.up, downColor: theme.down, noChangeColor: theme.text } },
        tooltip: { title: { color: theme.text }, legend: { color: theme.text } },
      },
      indicator: { tooltip: { title: { color: theme.text }, legend: { color: theme.text } } },
      xAxis: axis,
      yAxis: axis,
      separator: { color: theme.line },
    } as DeepPartial<Styles>;
  }
}

// As many decimals as the prices show, at most eight.
function precisionOf(prices: number[]): number {
  return Math.min(8, Math.max(0, ...prices.slice(-50).map((price) => (String(price).split('.')[1] ?? '').length)));
}

// The width of the bars read from them, when the page names none.
function periodOf(candles: { time: number }[]): Period {
  const seconds = candles.length > 1 ? candles[1].time - candles[0].time : 86400;

  if (seconds % 604800 === 0) return { type: 'week', span: seconds / 604800 };
  if (seconds % 86400 === 0) return { type: 'day', span: seconds / 86400 };
  if (seconds % 3600 === 0) return { type: 'hour', span: seconds / 3600 };

  return { type: 'minute', span: Math.max(1, Math.round(seconds / 60)) };
}
