import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';

// A market chart drawn by Lightweight Charts into an element: candles, the
// trades marked on them, the series drawn along — each read from the api as
// the layers of a market chart of symfony-trading —, in the colours of the
// design system. Shared by the twig component (market-chart.ts) and its vue
// twin (market-chart.vue), which only hand it their element and their source.
//
// The element holds `.market-chart--canvas`, `.market-chart--legend` and
// `.market-chart--empty`, as both twins draw them.
//
// What a page adds of its own — a zone drawn over the candles, an indicator
// of its own, a tool drawing on the chart — goes through Lightweight Charts'
// plugins, on the chart and the series it exposes (`api`, `candles`,
// `onDrawn`): primitives attached to a series or a pane, custom series.
//
// Drawn without TradingView's logo on the chart (`attributionLogo: false`):
// its licence then asks the application to credit it where its users read
// it — a link to https://www.tradingview.com/, in the footer of a page
// showing charts — and to keep its attribution notice in the code:
//
//   TradingView Lightweight Charts™
//   Copyright (с) 2025 TradingView, Inc. https://www.tradingview.com/

export type MarketChartSource = {
  // The market chart its layers are read as, from symfony-trading's endpoints.
  source: string;
  // What the chart is about, by its id, for the provider.
  scope?: string | null;
  // The width of its candles, for a provider offering several.
  timeframe?: string | null;
};

type Candle = { time: UTCTimestamp; open: number; high: number; low: number; close: number };

type Marker = { time: UTCTimestamp; side: 'buy' | 'sell'; price: number; pnl: number | null; label: string | null };

// The design system's categories a series without a colour of its own takes, in turn.
const SERIES_CATEGORIES = ['blue-jeans', 'mint', 'sunflower', 'lavender', 'bittersweet', 'aqua', 'pink-rose', 'grapefruit'];

type Series = { key: string; name: string; pane: number; color: string | null; points: { time: UTCTimestamp; value: number }[] };

type Layers = { candles: Candle[]; markers: Marker[]; series: Series[] };

// The roles of the design system, read where the chart is drawn so that a
// colour scheme reaches it as it reaches the rest of the page.
type MarketChartTheme = {
  text: string;
  line: string;
  surface: string;
  font: string;
  accent: string;
  up: string;
  down: string;
};

// The share of the height the candles keep when series are drawn beneath them.
const PRICE_PANE_STRETCH = 0.7;

export default class MarketChart {
  private chart?: IChartApi;
  private candleSeries?: ISeriesApi<'Candlestick'>;
  private markers?: ISeriesMarkersPluginApi<Time>;
  private lines: ISeriesApi<'Line'>[] = [];
  private layers: Layers = { candles: [], markers: [], series: [] };
  private drawnListeners: Set<(chart: MarketChart) => void> = new Set();

  constructor(
    private readonly el: HTMLElement,
    private readonly app: any,
    private readonly options: MarketChartSource,
    private readonly words: Record<'buy' | 'sell', string> = { buy: 'Buy', sell: 'Sell' },
  ) {}

  // The library's chart, for what a page draws over it; none before `start()`.
  get api(): IChartApi | undefined {
    return this.chart;
  }

  // The candles' series — the one a zone over the prices is attached to —;
  // none on a chart of series alone.
  get candles(): ISeriesApi<'Candlestick'> | undefined {
    return this.candleSeries;
  }

  // Called after every drawing: the series are there, what is attached to
  // them can be. Returns the way to stop.
  onDrawn(listener: (chart: MarketChart) => void): () => void {
    this.drawnListeners.add(listener);

    if (this.chart && (this.candleSeries || this.lines.length)) {
      listener(this);
    }

    return () => this.drawnListeners.delete(listener);
  }

  // Sized by the canvas, which CSS sizes: followed as it changes. The wheel
  // left to the page, which a chart among others must not stop scrolling:
  // the range is moved by dragging, zoomed on the axes — unless the chart
  // fills its frame (`wheel`), the page then nothing to scroll under it.
  async start(options: { wheel?: boolean } = {}): Promise<void> {
    const canvas = this.canvas();

    if (!canvas) {
      return;
    }

    this.chart = createChart(canvas, {
      autoSize: true,
      // Credited by the application instead (see above).
      layout: { attributionLogo: false },
      handleScroll: { mouseWheel: options.wheel ?? false },
      handleScale: { mouseWheel: options.wheel ?? false },
    });

    await this.read();
    this.draw(true);
  }

  // Read again in place: what is drawn stays until the new layers come, and
  // the range looked at is kept.
  async refresh(): Promise<void> {
    await this.read();
    this.draw(false);
  }

  // Drawn again in the colours of the page — a colour scheme switched.
  redraw(): void {
    this.draw(false);
  }

  destroy(): void {
    this.chart?.remove();
    this.chart = undefined;
    this.candleSeries = undefined;
    this.markers = undefined;
    this.lines = [];
    this.drawnListeners.clear();
  }

  private canvas(): HTMLElement | null {
    return this.el.querySelector<HTMLElement>('.market-chart--canvas');
  }

  // The three layers, read as any list of entities is read: through the
  // repositories generated from Candle, TradeMarker and TimeSeriesPoint,
  // which know their endpoints. A failure is thrown, not drawn as an empty
  // chart.
  private async read(): Promise<void> {
    const client = (this.app.getService('api') as any).client;
    const query = {
      chart: this.options.source,
      ...(this.options.scope ? { scope: this.options.scope } : {}),
      ...(this.options.timeframe ? { timeframe: this.options.timeframe } : {}),
    };
    const [candles, markers, points] = await Promise.all(
      ['candle', 'tradeMarker', 'timeSeriesPoint'].map((name) => client.getRepository(name).fetchList({ query }) as Promise<any[]>)
    );
    const read = (entity: any, name: string) => entity.getDataValue(name);

    this.layers = {
      candles: ascending(candles.map((candle) => ({
        time: read(candle, 'time') as UTCTimestamp,
        open: read(candle, 'open'),
        high: read(candle, 'high'),
        low: read(candle, 'low'),
        close: read(candle, 'close'),
      }))),
      markers: markers
        .map((marker) => ({
          time: read(marker, 'time') as UTCTimestamp,
          side: read(marker, 'side'),
          price: read(marker, 'price'),
          pnl: read(marker, 'pnl') ?? null,
          label: read(marker, 'label') ?? null,
        }))
        .sort((first, second) => first.time - second.time),
      series: this.seriesOf(points),
    };
  }

  // Points to series: one per key, with its label, pane and colour, its
  // values in time order and without their gaps.
  private seriesOf(points: any[]): Series[] {
    const read = (entity: any, name: string) => entity.getDataValue(name);
    const series = new Map<string, Series>();

    points.forEach((point) => {
      const key = read(point, 'series') as string;

      if (!series.has(key)) {
        series.set(key, {
          key,
          name: read(point, 'seriesLabel') ?? key,
          pane: read(point, 'pane') ?? 0,
          color: read(point, 'color') ?? null,
          points: [],
        });
      }

      const value = read(point, 'value');

      if (value !== null && value !== undefined) {
        series.get(key)!.points.push({ time: read(point, 'time') as UTCTimestamp, value });
      }
    });

    return [...series.values()].map((item) => ({ ...item, points: ascending(item.points) }));
  }

  // `fit`: the whole of the candles shown, on the first drawing; afterwards
  // the range looked at stays where it was.
  private draw(fit: boolean): void {
    if (!this.chart) {
      return;
    }

    const empty = this.el.querySelector<HTMLElement>('.market-chart--empty');
    const canvas = this.canvas();
    // A chart of series alone — an account's worth, with no market under it —
    // is drawn as well as one of candles.
    const nothing = this.layers.candles.length === 0 && this.layers.series.length === 0;

    if (empty && canvas) {
      empty.hidden = !nothing;
      canvas.hidden = nothing;
    }

    if (nothing) {
      return;
    }

    const theme = this.theme();
    this.chart.applyOptions({
      layout: {
        background: { type: ColorType.Solid, color: theme.surface },
        textColor: theme.text,
        fontFamily: theme.font,
        panes: { separatorColor: theme.line, separatorHoverColor: theme.line },
      },
      grid: { vertLines: { color: theme.line }, horzLines: { color: theme.line } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderColor: theme.line },
      // Down to a tenth of a pixel a candle: the whole of thousands of them
      // fits the width when the chart opens, and zooming in shows them apart.
      timeScale: { borderColor: theme.line, timeVisible: true, secondsVisible: false, minBarSpacing: 0.1 },
    });

    this.drawCandles(theme);
    this.drawSeries(theme);

    if (fit) {
      this.chart.timeScale().fitContent();
    }

    this.drawnListeners.forEach((listener) => listener(this));
  }

  private drawCandles(theme: MarketChartTheme): void {
    if (this.layers.candles.length === 0 && !this.candleSeries) {
      return;
    }

    this.candleSeries ??= this.chart!.addSeries(CandlestickSeries, {}, 0);
    this.candleSeries.applyOptions({
      upColor: theme.up,
      downColor: theme.down,
      borderVisible: false,
      wickUpColor: theme.up,
      wickDownColor: theme.down,
    });
    this.candleSeries.setData(this.layers.candles);

    // A buy below its candle pointing up, a sell above it pointing down; one
    // closing a trade coloured by what the trade made.
    const markers: SeriesMarker<Time>[] = this.layers.markers.map((marker) => ({
      time: marker.time,
      position: marker.side === 'buy' ? 'belowBar' : 'aboveBar',
      shape: marker.side === 'buy' ? 'arrowUp' : 'arrowDown',
      color: marker.pnl === null ? theme.accent : (marker.pnl >= 0 ? theme.up : theme.down),
      text: marker.label ?? this.words[marker.side],
    }));

    if (this.markers) {
      this.markers.setMarkers(markers);
    } else {
      this.markers = createSeriesMarkers(this.candleSeries, markers);
    }
  }

  // The series drawn along, drawn again whole: few, and their panes may change.
  // Named in the legend, not on the chart: a name over the plot hides the very
  // line it names; the axis keeps each one's last value, in its colour.
  private drawSeries(theme: MarketChartTheme): void {
    this.lines.forEach((line) => this.chart!.removeSeries(line));
    this.lines = this.layers.series.map((item, index) => {
      const line = this.chart!.addSeries(LineSeries, {
        color: this.seriesColor(item, index, theme),
        lineWidth: 2,
        priceLineVisible: false,
      }, item.pane);
      line.setData(item.points);

      return line;
    });

    // The candles keep most of the height; the panes beneath share the rest.
    const panes = this.chart!.panes();

    if (panes.length > 1) {
      panes[0].setStretchFactor(PRICE_PANE_STRETCH);
      panes.slice(1).forEach((pane) => pane.setStretchFactor((1 - PRICE_PANE_STRETCH) / (panes.length - 1)));
    }

    this.writeLegend(theme);
  }

  private writeLegend(theme: MarketChartTheme): void {
    const legend = this.el.querySelector<HTMLElement>('.market-chart--legend');

    if (!legend) {
      return;
    }

    legend.replaceChildren(...this.layers.series.map((item) => {
      const entry = document.createElement('li');
      entry.className = 'market-chart--legend-item';
      entry.style.setProperty('--market-chart-series-color', this.seriesColor(item, this.layers.series.indexOf(item), theme));
      entry.textContent = item.name;

      return entry;
    }));
    legend.hidden = this.layers.series.length === 0;
  }

  private theme(): MarketChartTheme {
    const style = getComputedStyle(this.el);
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;

    return {
      text: read('--text-color-muted', '#666666'),
      line: read('--border-color-discreet', '#e5e5e5'),
      surface: read('--surface-3', '#ffffff'),
      font: read('--font-family-base', 'sans-serif'),
      accent: read('--accent-9', '#6366f1'),
      up: read('--success-9', '#22c55e'),
      down: read('--error-9', '#ef4444'),
    };
  }

  // Its own colour where its provider gives one; else the next of the
  // categories, in the order of the series: no two lines alike by default.
  private seriesColor(item: Series, index: number, theme: MarketChartTheme): string {
    if (item.color) {
      return this.categoryColor(item.color, theme);
    }
    const unnamed = this.layers.series.slice(0, index).filter((other) => !other.color).length;

    return this.categoryColor(SERIES_CATEGORIES[unnamed % SERIES_CATEGORIES.length], theme);
  }

  private categoryColor(name: string, theme: MarketChartTheme): string {
    return getComputedStyle(this.el).getPropertyValue(`--cat-${name}-9`).trim() || theme.accent;
  }
}

// In strictly increasing time, as Lightweight Charts requires: the last of
// two values at the same time kept.
function ascending<T extends { time: UTCTimestamp }>(items: T[]): T[] {
  const byTime = new Map<number, T>();
  items.forEach((item) => byTime.set(item.time, item));

  return [...byTime.values()].sort((first, second) => first.time - second.time);
}
