import { dispose, init, type Chart, type DeepPartial, type KLineData, type Period, type Styles } from 'klinecharts';
import { mergeMarketChartLayers, readMarketChartLayers, type Candle, type ChartIndicator, type Layers, type Marker, type MarketChartSource, type Series } from './MarketChartLayers';
import { registerTradingExtensions, withAlpha, BOUNDARY_GRIP, BOUNDARY_OVERLAY, CHART_MARK_OVERLAY, CHART_SEGMENT_OVERLAY, CHART_ZONE_OVERLAY, SERIES_INDICATOR, SERIES_PRICE_INDICATOR, TRADE_SPAN_OVERLAY, type MarkColors } from '../KLine/tradingExtensions';

export type { ChartIndicator, MarketChartSource };

// A market chart drawn by KLineCharts (Apache 2.0, no mark of its own) into
// an element: candles, the trades marked on them, the series drawn along —
// each read from the api as the layers of a market chart of symfony-trading
// (MarketChartLayers) —, in the colours and the type face of the page.
// Shared by the twig component (market-chart.ts) and its vue twin
// (market-chart.vue), which only hand it their element and their source.
//
// What a trading screen draws by hand goes through the library: tools placed
// with the pointer (`draw`), their handles and dragging the library's;
// indicators switched on and off (`indicator`) — the library's own, and the
// design system's (tradingExtensions). A page adds its own the same way
// (`registerOverlay`, `registerIndicator`), on the chart `api` exposes.
//
// A chart of series alone — an account's worth, no market under it — draws
// its first series as the area the candles would have been, the others as
// lines beside it, in their pane.
//
// The candles come a page at a time: the last ones first, then, each time
// the reader scrolls back to the first one held, the page before it — the
// trades and the series of its period with it —, until one brings no older
// candle.

// The reader's drawings, one group: cleared together.
const DRAWINGS = 'drawings';

const MARKERS = 'markers';

// The zones a provider draws over the candles, one group: drawn again together.
const ZONES = 'zones';

// The straight lines a provider draws over the candles, one group: drawn again together.
const SEGMENTS = 'segments';

// The moment the chart is cut at, dragged by the reader: one, apart from the
// drawings — never cleared with them.
const BOUNDARY = 'boundary';

// The moments the page marks (`setMarks`), one group: drawn again together;
// and the one the reader is placing (`placeMark`), apart.
const MARKS = 'marks';

const PLACING = 'mark-placing';

// How far the pointer goes, in pixels, before a mark pressed is dragged: a
// click whose hand trembled moves nothing.
const MARK_DRAG_LEAST = 4;

const CANDLE_PANE = 'candle_pane';

const X_AXIS_PANE = 'x_axis_pane';

// The width of a bar a chart starts at when its page says none, what
// `resetView` puts back.
const DEFAULT_BAR_SPACE = 10;

// How much a step of `zoom` widens or narrows the bars.
const ZOOM_STEP = 1.25;

// How many older pages a chart read again reads at most to stand where the
// reader stood: past them, it starts from the oldest it has.
const PAGES_TO_REACH = 20;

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

// The design system's categories a series without a colour of its own takes, in turn.
const SERIES_CATEGORIES = ['blue-jeans', 'mint', 'sunflower', 'lavender', 'bittersweet', 'aqua', 'pink-rose', 'grapefruit'];

// What is drawn of the trades: the label of each order (`labels`), the
// dashed line from entry to exit (`lines`), the ground of the time held
// (`zones`) — each on unless set off.
export type TradeLayers = { labels: boolean; lines: boolean; zones: boolean };

type Theme = { text: string; line: string; accent: string; up: string; down: string; font: string };

// What a reader leaves of a chart and finds again: how wide its bars are —
// kept whether they follow the last bar or not —, the last moment at its
// right edge — null while it follows the last bar —, and what they drew on
// it, each drawing its tool and its points in time (milliseconds) and price
// — whatever the width of the candles.
export type MarketChartView = { barSpace: number; timestamp: number | null };

export type MarketChartDrawing = { name: string; points: Array<{ timestamp: number; value: number }> };

// The height of each pane under the prices the reader resized — a curve's,
// by its pane's id (`series_pane_1`) —, in pixels: the prices take the rest.
export type MarketChartPanes = Record<string, number>;

// A moment a page marks on the chart (`setMarks`): its id, the page's; its
// moment, in seconds since the epoch; its title, written at its foot; its
// colour, a category of the design system (`lavender`) — none, a grey.
export type MarketChartMark = { id: string; time: number; label: string; color?: string | null };

// What the page is told of its marks: one clicked, one dragged to another
// moment (seconds).
export type MarketChartMarkHandlers = { onPick?: (id: string) => void; onMove?: (id: string, time: number) => void };

export type MarketChartState = { view: MarketChartView | null; drawings: MarketChartDrawing[]; panes?: MarketChartPanes };

export default class MarketChart {
  private chart: Chart | null = null;
  private layers: Layers = { candles: [], markers: [], series: [], zones: [], segments: [] };
  // Where the reader stood before the bars were read again: put back once
  // they are (`keepView`, `restoreView`).
  private kept: MarketChartView | null = null;
  // What a chart started with a state draws once its bars are in.
  private pendingDrawings: MarketChartDrawing[] = [];
  // The panes under the prices as the reader sized them: given again to each
  // pane drawn anew — a curve read again, the chart started with a state.
  private paneHeights: MarketChartPanes = {};
  // Told when the reader changed the view or the drawings (`listenState`).
  private stateListener: (() => void) | null = null;
  // Nothing told while the chart puts back what it was started with: the
  // view moved there, the drawings not drawn yet — a state told then would
  // be one without them.
  private restoring = false;
  // Said once the bars are in sight, where the reader stood, their drawings
  // on them — or once there is nothing to show: what `start()` waits for.
  private shown: () => void = () => {};
  // Counted at each feeding: an older page arriving after the bars were read
  // again is not the chart's any more.
  private fed = 0;
  // Counted at each reading of the last page: what was read for layers since
  // replaced — the chart read again meanwhile, after a boundary moved, in
  // another width — is dropped, never merged into the new ones.
  private reading = 0;
  private tradeLayers: TradeLayers = { labels: true, lines: true, zones: true };
  // The width of a bar it starts at, and goes back to (`resetView`).
  private barSpace = DEFAULT_BAR_SPACE;
  private marks: MarketChartMark[] = [];
  private markHandlers: MarketChartMarkHandlers = {};
  // Told the moment the reader placed a mark at, or null once it is given up.
  private placed: ((time: number | null) => void) | null = null;

  constructor(
    private readonly el: HTMLElement,
    private readonly app: any,
    private options: MarketChartSource,
    private readonly words: Record<'buy' | 'sell', string> = { buy: 'Buy', sell: 'Sell' },
  ) {}

  // The library's chart, for what a page draws of its own; none before `start()`.
  get api(): Chart | null {
    return this.chart;
  }

  // A chart among others leaves the wheel to the page, which it must not
  // stop scrolling; one filling its frame (`wheel`) zooms with it. Resolved
  // once it is shown as it will stay — its bars, where the reader stood,
  // their drawings —: what a page shows a spinner over until then. Given a
  // `state` — what a reader left of it —, it opens where they stood, the
  // older pages read as far as that, their drawings on it; else its last
  // bars, each `barSpace` pixels wide — narrower, more of them in sight.
  async start(options: { wheel?: boolean; state?: MarketChartState | null; barSpace?: number } = {}): Promise<void> {
    const canvas = this.canvas();

    if (!canvas) {
      return;
    }

    registerTradingExtensions();
    this.chart = init(canvas);
    this.redraw();
    this.chart?.setZoomEnabled(options.wheel ?? false);
    this.barSpace = options.barSpace ?? DEFAULT_BAR_SPACE;
    this.chart?.setBarSpace(this.barSpace);
    // The time scale double-clicked, the view as it was at first, as on any
    // trading screen — the price scale's the library's own, back to fitting
    // the prices.
    canvas.addEventListener('dblclick', this.onDoubleClick);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.chart?.subscribeAction('onZoom', this.tellState);
    this.chart?.subscribeAction('onScroll', this.tellState);
    // A pane under the prices resized: its height kept, then told.
    this.chart?.subscribeAction('onPaneDrag', this.onPaneDrag);

    this.kept = options.state?.view ?? null;
    this.paneHeights = { ...(options.state?.panes ?? {}) };
    this.pendingDrawings = options.state?.drawings ?? [];
    this.restoring = true;
    const shown = new Promise<void>((resolve) => {
      this.shown = resolve;
    });
    await this.read();
    await this.reach(this.kept?.timestamp ?? null);
    this.feed();
    await shown;
  }

  // What the reader left of it now: where they stand, what they drew, how
  // high they made the panes under the prices.
  get state(): MarketChartState {
    return {
      panes: { ...this.paneHeights },
      view: this.currentView(),
      drawings: (this.chart?.getOverlays({ groupId: DRAWINGS }) ?? []).map((overlay) => ({
        name: overlay.name,
        points: overlay.points
          .filter((point) => typeof point.timestamp === 'number' && typeof point.value === 'number')
          .map((point) => ({ timestamp: point.timestamp as number, value: point.value as number })),
      })),
    };
  }

  // Told each time the reader zooms, scrolls, draws, moves or removes a
  // drawing — at every notch of the wheel: whoever keeps it waits for it to
  // settle.
  listenState(listener: (() => void) | null): void {
    this.stateListener = listener;
  }

  // Read again: the bars and what is drawn of them; the reader's drawings
  // stay, and so does where they stood — the width of a bar, the last bar
  // they saw at the right edge —, a chart following the last bar following
  // it still.
  async refresh(): Promise<void> {
    this.keepView();
    await this.read();
    await this.reach(this.kept?.timestamp ?? null);
    this.feed();
    this.chart?.resetData();
    // Each load the library makes meanwhile — a symbol, a period, the
    // data reset, each one loading the bars again — is put back where the
    // reader stood: kept until the last.
    this.kept = null;
  }

  // Another width of the candles, read again in place: the reader's
  // drawings and the indicators stay — they stand in time and price.
  async setTimeframe(timeframe: string): Promise<void> {
    this.options = { ...this.options, timeframe };
    await this.refresh();
  }

  // The indicators the reader added, drawn in place of those before: read
  // again where they stand, their drawings kept.
  async setIndicators(indicators: ChartIndicator[]): Promise<void> {
    this.options = { ...this.options, indicators };
    await this.refresh();
  }

  get timeframe(): string | null {
    return this.options.timeframe ?? null;
  }

  // Where the prices' pane ends, in pixels from the top of the chart: what a
  // page lays over the chart at the foot of the prices, above the panes
  // beneath them. None before the chart is drawn.
  get pricesBottom(): number | null {
    const size = this.chart?.getSize(CANDLE_PANE);

    return size ? size.top + size.height : null;
  }

  // Drawn again in the colours and the face of the page — a colour scheme, a
  // theme switched.
  redraw(): void {
    if (!this.chart) {
      return;
    }

    this.chart.setStyles(this.styles());
  }

  // Closer (`1`) or farther (`-1`) by a step — whether the wheel zooms or
  // not.
  zoom(step: 1 | -1): void {
    const main = this.chart?.getSize(CANDLE_PANE, 'main');

    if (!this.chart || !main) {
      return;
    }

    const enabled = this.chart.isZoomEnabled();
    // Following the last bar, about it — it stays at the right edge, no gap
    // left after it —; else about the middle of what is in sight.
    const bars = this.chart.getDataList();
    const last = this.currentView()?.timestamp === null && bars.length
      ? (this.chart.convertToPixel({ timestamp: bars[bars.length - 1].timestamp }, { paneId: CANDLE_PANE }) as { x?: number }).x
      : undefined;

    this.chart.setZoomEnabled(true);
    this.chart.zoomAtCoordinate(step > 0 ? ZOOM_STEP : 1 / ZOOM_STEP, { x: last ?? main.width / 2, y: main.height / 2 });
    this.chart.setZoomEnabled(enabled);
    // The library tells its own zooms, not those asked of it.
    this.tellState();
  }

  // Some of the trades' marks alone — many trades, their labels over each
  // other —, drawn again at once.
  setTradeLayers(layers: Partial<TradeLayers>): void {
    this.tradeLayers = { ...this.tradeLayers, ...layers };
    this.mark();
  }

  // A moment (seconds) brought into sight, the bars as wide.
  scrollTo(time: number): void {
    this.chart?.scrollToTimestamp(time * 1000);
    this.tellState();
  }

  // The view as it was at first: the bars as wide, the last one in sight.
  resetView(): void {
    this.chart?.setBarSpace(this.barSpace);
    this.chart?.scrollToRealTime();
    this.tellState();
  }

  destroy(): void {
    const canvas = this.canvas();

    // A chart taken down tells nothing more, and is waited for no longer.
    this.stateListener = null;
    this.shown();
    this.cancelPlacing();

    canvas?.removeEventListener('dblclick', this.onDoubleClick);
    canvas?.removeEventListener('pointermove', this.onPointerMove);
    canvas?.removeEventListener('pointerleave', this.onPointerLeave);

    if (this.chart) {
      dispose(this.chart);
    }
    this.chart = null;
  }

  // A tool placed with the pointer: the library's (`segment`,
  // `horizontalStraightLine`, `fibonacciLine`…) or the design system's
  // (`tradingZone`). Drawn in the accent.
  draw(tool: string): void {
    this.drawing({ name: tool, points: [] });
  }

  clearDrawings(): void {
    this.chart?.removeOverlay({ groupId: DRAWINGS });
    this.tellState();
  }

  // A drawing, placed with the pointer when it has no points, drawn where
  // they are when it has; the reader's changes to it told.
  private drawing({ name, points }: MarketChartDrawing): void {
    const theme = this.theme();
    const told = () => {
      this.tellState();

      return false;
    };

    this.chart?.createOverlay({
      name,
      groupId: DRAWINGS,
      ...(points.length ? { points } : {}),
      extendData: { color: theme.accent },
      styles: { line: { color: theme.accent }, polygon: { color: withAlpha(theme.accent, 0.16), borderColor: theme.accent } },
      onDrawEnd: told,
      onPressedMoveEnd: told,
      onRemoved: told,
    });
  }

  private tellState = (): void => {
    if (!this.restoring) {
      this.stateListener?.();
    }
  };

  private onPaneDrag = (): void => {
    this.paneHeights = this.currentPaneHeights();
    this.tellState();
  };

  // The panes under the prices as they stand: neither the prices' nor the
  // time axis's, which take what is left.
  private currentPaneHeights(): MarketChartPanes {
    const panes = this.chart?.getPaneOptions();

    return Object.fromEntries((Array.isArray(panes) ? panes : [])
      .filter((pane) => pane.id !== CANDLE_PANE && pane.id !== X_AXIS_PANE)
      .map((pane) => [pane.id, pane.height]));
  }

  // Each pane there is given the height the reader left it at.
  private sizePanes(): void {
    Object.entries(this.paneHeights).forEach(([id, height]) => {
      if (this.chart?.getPaneOptions(id)) {
        this.chart.setPaneOptions({ id, height });
      }
    });
  }

  // A moment the chart is cut at (`timestamp`, seconds since the epoch), a
  // line the reader drags, the part before it shaded: where a calculation
  // starts. Moved and let go, `onMove` is told the moment it was left at;
  // none given, no line.
  setBoundary(timestamp: number | null, label: string | null = null, onMove: ((timestamp: number) => void) | null = null): void {
    this.chart?.removeOverlay({ groupId: BOUNDARY });

    if (!this.chart || timestamp === null) {
      return;
    }

    // Discreet: in the muted colour of the chart's texts, not the accent.
    const color = this.theme().text;
    // Only its time is read; its point, its handle, held at the last price,
    // in sight.
    const bars = this.chart.getDataList();
    const value = bars.length ? bars[bars.length - 1].close : 0;

    this.chart.createOverlay({
      name: BOUNDARY_OVERLAY,
      groupId: BOUNDARY,
      points: [{ timestamp: timestamp * 1000, value }],
      extendData: { color, label },
      styles: { point: { color, borderColor: color, activeColor: color, activeBorderColor: color } },
      onPressedMoveEnd: ({ overlay }) => {
        const moved = overlay.points[0]?.timestamp;

        if (onMove && moved !== undefined) {
          onMove(Math.round(moved / 1000));
        }

        return false;
      },
    });
  }

  // The moments the page marks, drawn in place of those before: a line
  // each, its title in a tag at its foot, in its colour or a discreet grey;
  // its tag clicked, `onPick` is told its id, dragged, `onMove` its id and
  // the moment it was left at.
  setMarks(marks: MarketChartMark[], handlers: MarketChartMarkHandlers = {}): void {
    this.marks = marks;
    this.markHandlers = handlers;
    this.drawMarks();
  }

  // A mark placed with the pointer, as a drawing is: the moment the reader
  // clicked at (seconds), the bar's; null when given up — another placed
  // meanwhile, the chart taken down. Nothing stays drawn of it: the page
  // draws it once it holds it (`setMarks`).
  placeMark(): Promise<number | null> {
    this.cancelPlacing();

    return new Promise((resolve) => {
      if (!this.chart) {
        resolve(null);

        return;
      }

      this.placed = resolve;
      this.chart.createOverlay({
        name: CHART_MARK_OVERLAY,
        groupId: PLACING,
        extendData: { colors: this.markColors() },
        onDrawEnd: ({ overlay }) => {
          const timestamp = overlay.points[0]?.timestamp;

          this.placed = null;
          this.chart?.removeOverlay({ groupId: PLACING });
          resolve(timestamp === undefined ? null : Math.round(timestamp / 1000));

          return false;
        },
      });
    });
  }

  private cancelPlacing(): void {
    this.chart?.removeOverlay({ groupId: PLACING });
    this.placed?.(null);
    this.placed = null;
  }

  private drawMarks(): void {
    this.chart?.removeOverlay({ groupId: MARKS });

    if (!this.chart) {
      return;
    }

    // Only its time is read; its point held at the last price, in sight.
    const bars = this.chart.getDataList();
    const value = bars.length ? bars[bars.length - 1].close : 0;

    this.marks.forEach((mark) => {
      const point = { timestamp: mark.time * 1000, value };
      let pressedAt: number | undefined;

      this.chart!.createOverlay({
        name: CHART_MARK_OVERLAY,
        groupId: MARKS,
        points: [point],
        extendData: { colors: this.markColors(mark.color), label: mark.label },
        onClick: () => {
          this.markHandlers.onPick?.(mark.id);

          return false;
        },
        onPressedMoveStart: ({ x }) => {
          pressedAt = x;

          return false;
        },
        onPressedMoveEnd: ({ overlay, x }) => {
          const moved = overlay.points[0]?.timestamp;

          if (moved === undefined || moved === point.timestamp) {
            return false;
          }

          // The library lays what it is pressed on a bar, however little the
          // pointer went: a mark left on its own bar goes back to its moment.
          if (pressedAt === undefined || x === undefined || Math.abs(x - pressedAt) < MARK_DRAG_LEAST || this.onSameBar(moved, point.timestamp)) {
            this.chart?.overrideOverlay({ id: overlay.id, points: [point] });
          } else {
            this.markHandlers.onMove?.(mark.id, Math.round(moved / 1000));
          }

          return false;
        },
      });
    });
  }

  // Whether two moments are drawn at the same place: on one bar.
  private onSameBar(one: number, other: number): boolean {
    const x = (timestamp: number) => (this.chart?.convertToPixel({ timestamp }, { paneId: CANDLE_PANE }) as { x?: number } | undefined)?.x;

    return x(one) === x(other);
  }

  // Those of a mark: of a category of the design system, its tag on a light
  // ground of it, else the greys of the page — there to be read, not seen first.
  private markColors(category: string | null = null): MarkColors {
    const style = getComputedStyle(this.el);
    const theme = this.theme();
    const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
    const own = category ? `--cat-${category}` : null;

    return own && style.getPropertyValue(`${own}-9`).trim()
      ? { line: read(`${own}-9`, theme.text), ground: read(`${own}-3`, theme.line), edge: read(`${own}-7`, theme.text), ink: read(`${own}-11`, theme.text) }
      : { line: read('--border-color-strong', theme.text), ground: read('--surface-2', theme.line), edge: read('--border-color-region', theme.text), ink: theme.text };
  }

  // An indicator on or off: on the prices when it reads as one (`MA`,
  // `BOLL`, `DONCHIAN`), else in a pane of its own (`VOL`, `MACD`,
  // `MA_DISTANCE`). Says whether it is on now.
  indicator(name: string, onPrices: boolean): boolean {
    if (!this.chart) {
      return false;
    }

    if (this.chart.getIndicators({ name }).length > 0) {
      this.chart.removeIndicator({ name });

      return false;
    }

    this.chart.createIndicator(onPrices ? { name, paneId: CANDLE_PANE } : name, onPrices);

    return true;
  }

  private onDoubleClick = (event: MouseEvent): void => {
    const axis = this.chart?.getSize(X_AXIS_PANE, 'main');
    const at = this.pointerOf(event);

    if (axis && at && at.y >= axis.top && at.y < axis.top + axis.height) {
      this.resetView();
    }
  };

  // The library shows a hand over whatever it draws: the boundary moves
  // sideways, so the arrows saying so while the pointer is on its grip
  // (`market-chart--boundary`) — read from where the pointer is, at each
  // move, so that no way out of it, a drag or an axis reached, leaves them on.
  private onPointerMove = (event: PointerEvent): void => {
    this.el.classList.toggle('market-chart--boundary', this.onBoundary(event));
  };

  private onPointerLeave = (): void => {
    this.el.classList.remove('market-chart--boundary');
  };

  private onBoundary(event: MouseEvent): boolean {
    const timestamp = this.chart?.getOverlays({ groupId: BOUNDARY })[0]?.points[0]?.timestamp;
    const main = this.chart?.getSize(CANDLE_PANE, 'main');
    const at = this.pointerOf(event);

    if (!this.chart || timestamp === undefined || !main || !at) {
      return false;
    }

    const x = (this.chart.convertToPixel({ timestamp }, { paneId: CANDLE_PANE }) as { x?: number }).x;

    return x !== undefined
      && at.y >= main.top && at.y < main.top + main.height
      && Math.abs(at.x - main.left - x) <= BOUNDARY_GRIP / 2;
  }

  // Where the pointer is, in pixels from the chart's top left corner.
  private pointerOf(event: MouseEvent): { x: number; y: number } | null {
    const rect = this.canvas()?.getBoundingClientRect();

    return rect ? { x: event.clientX - rect.left, y: event.clientY - rect.top } : null;
  }

  private canvas(): HTMLElement | null {
    return this.el.querySelector<HTMLElement>('.market-chart--canvas');
  }

  private async read(): Promise<void> {
    const reading = ++this.reading;
    const layers = await readMarketChartLayers(this.app, this.options);

    if (reading === this.reading) {
      this.layers = layers;
    }
  }

  // The bars handed to the library — the candles, or the first series as an
  // area —, then the series beside them and the trades on them.
  private feed(): void {
    const empty = this.el.querySelector<HTMLElement>('.market-chart--empty');
    const canvas = this.canvas();
    const base = this.layers.candles.length ? null : (this.layers.series.find((item) => item.pane === 0) ?? this.layers.series[0] ?? null);
    const nothing = !this.layers.candles.length && !base;

    if (empty && canvas) {
      empty.hidden = !nothing;
      canvas.hidden = nothing;
    }

    if (!this.chart || nothing) {
      this.shown();

      return;
    }

    const theme = this.theme();
    const bars = base ? base.points.map((point) => ({ timestamp: point.time * 1000, open: point.value, high: point.value, low: point.value, close: point.value })) : this.candleBars();
    const times = bars.map((bar) => bar.timestamp / 1000);

    this.chart.setStyles({
      candle: base
        ? { type: 'area', area: { lineColor: this.seriesColor(base, theme), backgroundColor: [{ offset: 0, color: withAlpha(this.seriesColor(base, theme), 0.02) }, { offset: 1, color: withAlpha(this.seriesColor(base, theme), 0.18) }] }, tooltip: { showRule: 'none' } }
        : { type: 'candle_solid', tooltip: { showRule: 'always' } },
    } as DeepPartial<Styles>);
    // Its legend titled by the name given it, and untitled without one.
    this.chart.setStyles({ candle: { tooltip: { title: { show: Boolean(this.options.symbol) } } } } as DeepPartial<Styles>);
    this.chart.setSymbol({ ticker: this.options.symbol ?? '', pricePrecision: precisionOf(bars.map((bar) => bar.close)) });
    this.chart.setPeriod(PERIODS[this.options.timeframe ?? ''] ?? periodOf(times));
    const fed = ++this.fed;

    this.chart.setDataLoader({
      // A page at a time, the older ones as the reader scrolls back to them
      // (`forward`, the library's word for before): a chart of series alone
      // has them all at once.
      getBars: async ({ type, timestamp, callback }) => {
        if (type === 'forward' && !base && timestamp !== null) {
          const older = await this.readOlder(timestamp / 1000);

          if (fed !== this.fed) {
            return;
          }

          callback(this.candleBars(older), { forward: older.length > 0 });
          this.drawSeries(theme);
          this.drawZones(theme);
          this.drawSegments(theme);
          this.sizePanes();
          this.mark();

          return;
        }

        callback(type === 'init' ? bars : [], { forward: type === 'init' && !base && bars.length > 0 });

        if (type === 'init') {
          this.restoreView();
          // What a reader drew, once there are bars to draw it on.
          this.pendingDrawings.splice(0).forEach((drawing) => this.drawing(drawing));
          this.restoring = false;
          this.drawSeries(theme);
          this.drawZones(theme);
          this.drawSegments(theme);
          this.sizePanes();
          this.mark();
          this.drawMarks();
          this.shown();
        }
      },
    });
  }

  // The width of a bar, and the last bar at the right edge when the reader
  // has moved away from the last bar there is.
  private keepView(): void {
    this.kept = this.currentView();
  }

  private currentView(): MarketChartView | null {
    const bars = this.chart?.getDataList() ?? [];

    if (!this.chart || !bars.length) {
      return null;
    }

    // The bar `scrollToTimestamp` puts back at the right edge: the library
    // ends what is in sight two bars past the one it scrolls to — read one
    // bar further, a chart put back would stand a bar later each time.
    const right = Math.min(bars.length + 1, Math.ceil(this.chart.getVisibleRange().realTo)) - 2;

    return { barSpace: this.chart.getBarSpace().bar, timestamp: right >= 0 && right < bars.length - 1 ? bars[right].timestamp : null };
  }

  private restoreView(): void {
    if (!this.chart || !this.kept) {
      return;
    }

    this.chart.setBarSpace(this.kept.barSpace);
    if (this.kept.timestamp !== null) {
      this.chart.scrollToTimestamp(this.kept.timestamp);
    }
  }

  // The page before a moment (seconds) merged with the layers held: its
  // candles older than those held, none once there are no more — nor when
  // the layers were read again while it was on its way.
  private async readOlder(before: number): Promise<Candle[]> {
    const reading = this.reading;
    const page = await readMarketChartLayers(this.app, this.options, before);

    if (reading !== this.reading) {
      return [];
    }

    const first = this.layers.candles[0]?.time ?? Infinity;
    const older = page.candles.filter((candle) => candle.time < Math.min(before, first));

    this.layers = mergeMarketChartLayers({ ...page, candles: older }, this.layers);

    return older;
  }

  // Older pages read until the moment the reader stood at (milliseconds) is
  // held — `PAGES_TO_REACH` at most —: a chart read again shows it again.
  private async reach(timestamp: number | null): Promise<void> {
    for (let page = 0; timestamp !== null && page < PAGES_TO_REACH; page++) {
      const first = this.layers.candles[0]?.time;

      if (first === undefined || timestamp >= first * 1000 || !(await this.readOlder(first)).length) {
        return;
      }
    }
  }

  private candleBars(candles: Candle[] = this.layers.candles): KLineData[] {
    return candles.map((candle) => ({
      timestamp: candle.time * 1000,
      open: candle.open,
      high: candle.high,
      low: candle.low,
      close: candle.close,
      volume: candle.volume ?? undefined,
    }));
  }

  // Each series a line named in the pane's legend: on the prices for pane 0,
  // else in a pane of its own — the series of a same pane sharing it.
  private drawSeries(theme: Theme): void {
    if (!this.chart) {
      return;
    }

    this.chart.removeIndicator({ name: SERIES_INDICATOR });
    this.chart.removeIndicator({ name: SERIES_PRICE_INDICATOR });

    this.layers.series.forEach((item, index) => {
      const onPrices = item.pane === 0;

      this.chart!.createIndicator({
        name: onPrices ? SERIES_PRICE_INDICATOR : SERIES_INDICATOR,
        id: `series-${item.key}`,
        shortName: item.name,
        paneId: onPrices ? CANDLE_PANE : `series_pane_${item.pane}`,
        extendData: Object.fromEntries(item.points.map((point) => [point.time * 1000, point.value])),
        styles: { lines: [{ color: this.seriesColor(item, theme, index), size: 2 }] },
      }, true);
    });
  }

  // Each zone a ground over the prices, in its colour — or the next of the
  // categories —, from its start to its end, or on to the last bar while it
  // still stands; drawn under the trades, which come after.
  private drawZones(theme: Theme): void {
    if (!this.chart) {
      return;
    }

    this.chart.removeOverlay({ groupId: ZONES });

    const bars = this.chart.getDataList();
    const last = bars.length ? bars[bars.length - 1].timestamp : null;
    const style = getComputedStyle(this.el);

    this.layers.zones.forEach((zone) => {
      const end = zone.to !== null ? zone.to * 1000 : last;

      if (end === null) {
        return;
      }

      const color = (zone.color && style.getPropertyValue(`--cat-${zone.color}-9`).trim()) || theme.accent;

      this.chart!.createOverlay({
        name: CHART_ZONE_OVERLAY,
        groupId: ZONES,
        lock: true,
        points: [{ timestamp: zone.from * 1000, value: zone.high }, { timestamp: end, value: zone.low }],
        extendData: { color, label: zone.label, opacity: zone.opacity, band: zone.band },
      });
    });
  }

  // Each segment a straight line over the prices, in its colour — or the
  // accent —, from its start to its end; drawn over the zones, under the
  // trades.
  private drawSegments(theme: Theme): void {
    if (!this.chart) {
      return;
    }

    this.chart.removeOverlay({ groupId: SEGMENTS });

    const style = getComputedStyle(this.el);

    this.layers.segments.forEach((segment) => {
      this.chart!.createOverlay({
        name: CHART_SEGMENT_OVERLAY,
        groupId: SEGMENTS,
        lock: true,
        points: [{ timestamp: segment.from * 1000, value: segment.start }, { timestamp: segment.to * 1000, value: segment.end }],
        extendData: { color: (segment.color && style.getPropertyValue(`--cat-${segment.color}-9`).trim()) || theme.accent, label: segment.label },
      });
    });
  }

  // The orders, each an annotation on its bar, worded by its side or label:
  // one closing a trade in the colour of what it made, any other in the
  // accent. A trade whose two orders are known (`trade`) drawn between them
  // first, under the annotations, in the colour of its closing one.
  private mark(): void {
    if (!this.chart) {
      return;
    }

    const theme = this.theme();
    const colorOf = (marker: Marker) => (marker.pnl === null ? theme.accent : marker.pnl >= 0 ? theme.up : theme.down);

    this.chart.removeOverlay({ groupId: MARKERS });

    const { labels, lines, zones } = this.tradeLayers;

    if (lines || zones) {
      tradesOf(this.layers.markers).forEach(([entry, exit]) => this.chart?.createOverlay({
        name: TRADE_SPAN_OVERLAY,
        groupId: MARKERS,
        lock: true,
        points: [entry, exit].map((marker) => ({ timestamp: marker.time * 1000, value: marker.price })),
        extendData: { color: colorOf(exit), line: lines, zone: zones },
      }));
    }

    (labels ? this.layers.markers : []).forEach((marker) => {
      const color = colorOf(marker);

      this.chart?.createOverlay({
        name: 'simpleAnnotation',
        groupId: MARKERS,
        lock: true,
        points: [{ timestamp: marker.time * 1000, value: marker.price }],
        extendData: marker.label ?? this.words[marker.side],
        styles: {
          line: { color },
          polygon: { color, borderColor: color },
          text: { color: '#ffffff', backgroundColor: color, borderColor: color },
        },
      });
    });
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
      // The face the page writes in, as its theme sets it: a canvas cannot
      // inherit one, so it is read and handed over, again on each redrawing.
      font: style.fontFamily || 'sans-serif',
    };
  }

  // The roles of the design system, as the library names its colours; every
  // text of the library in the page's face, whatever its default.
  private styles(): DeepPartial<Styles> {
    const theme = this.theme();
    const axis = { axisLine: { color: theme.line }, tickLine: { color: theme.line }, tickText: { color: theme.text } };
    const styles = {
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
    };

    return withFamily(this.chart?.getStyles() ?? {}, theme.font, styles) as DeepPartial<Styles>;
  }

  // Its own colour where its provider gives one; else the next of the
  // categories, in the order of the series: no two lines alike by default.
  private seriesColor(item: Series, theme: Theme, index: number = this.layers.series.indexOf(item)): string {
    const style = getComputedStyle(this.el);
    const unnamed = this.layers.series.slice(0, index).filter((other) => !other.color).length;
    const name = item.color ?? SERIES_CATEGORIES[unnamed % SERIES_CATEGORIES.length];

    return style.getPropertyValue(`--cat-${name}-9`).trim() || theme.accent;
  }
}

// Every text family of the library's styles (`family`, `textFamily`) set to
// the page's, over what the chart already holds; the colours given merged in.
function withFamily(current: any, family: string, overrides: any): any {
  const walk = (node: any, override: any): any => {
    if (Array.isArray(node)) {
      return node.map((item, index) => walk(item, override?.[index]));
    }

    if (!node || typeof node !== 'object') {
      return override !== undefined ? override : node;
    }

    const result: any = {};
    const keys = new Set([...Object.keys(node), ...Object.keys(override ?? {})]);

    keys.forEach((key) => {
      if (key === 'family' || key === 'textFamily') {
        result[key] = family;
      } else {
        result[key] = walk(node[key], override?.[key]);
      }
    });

    return result;
  };

  return walk(current, overrides);
}

// The trades the markers close: for each name of trade, its first order
// and its last, in time — a trade with one order known yet left out.
function tradesOf(markers: Marker[]): [Marker, Marker][] {
  const byTrade = new Map<string, Marker[]>();

  markers.forEach((marker) => {
    if (marker.trade !== null) {
      byTrade.set(marker.trade, [...(byTrade.get(marker.trade) ?? []), marker]);
    }
  });

  return [...byTrade.values()]
    .filter((orders) => orders.length > 1)
    .map((orders) => {
      const sorted = [...orders].sort((first, second) => first.time - second.time);

      return [sorted[0], sorted[sorted.length - 1]];
    });
}

// As many decimals as the prices show, at most eight.
function precisionOf(prices: number[]): number {
  return Math.min(8, Math.max(0, ...prices.slice(-50).map((price) => (String(price).split('.')[1] ?? '').length)));
}

// The width of the bars read from their times, when the page names none.
function periodOf(times: number[]): Period {
  const seconds = times.length > 1 ? times[1] - times[0] : 86400;

  if (seconds % 604800 === 0) return { type: 'week', span: seconds / 604800 };
  if (seconds % 86400 === 0) return { type: 'day', span: seconds / 86400 };
  if (seconds % 3600 === 0) return { type: 'hour', span: seconds / 3600 };

  return { type: 'minute', span: Math.max(1, Math.round(seconds / 60)) };
}
