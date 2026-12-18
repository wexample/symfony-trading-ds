// Seconds since the epoch, UTC: the time of a bar, of a point, of a trade.
export type UTCTimestamp = number;

// The layers of a market chart, read from the api as any list of
// entities is read — through the repositories generated from Candle,
// TradeMarker, TimeSeriesPoint, ChartZone and ChartSegment, which know
// their endpoints — for
// MarketChart to draw. A failure is thrown,
// not drawn as an empty chart. `before` (seconds) asks for the page before
// that moment — the chart scrolled back past its first candle —, merged
// with those held (`mergeMarketChartLayers`).

// An indicator the reader added to the chart (market-chart-indicators): its
// id, theirs; its kind, one the application offers; its settings. Its series
// are drawn by the provider along its own (symfony-trading's
// `AbstractMarketChartProvider::indicators()`). One `hidden` for a while
// keeps its settings and is not asked for.
export type ChartIndicator = { id: string; type: string; parameters: Record<string, string | number>; hidden?: boolean };

export type MarketChartSource = {
  // The market chart its layers are read as, from symfony-trading's endpoints.
  source: string;
  // What the chart is about, by its id, for the provider.
  scope?: string | null;
  // The name it goes by in its legend — the market's, `BTC · hyperliquid` —;
  // none, no title there: never the id of what it is about.
  symbol?: string | null;
  // The width of its candles, for a provider offering several.
  timeframe?: string | null;
  // The indicators the reader added to it, drawn with its series.
  indicators?: ChartIndicator[] | null;
};

export type Candle = { time: UTCTimestamp; open: number; high: number; low: number; close: number; volume: number | null };

// `trade` names the trade an order opens or closes: the two orders of one
// trade share it.
export type Marker = { time: UTCTimestamp; side: 'buy' | 'sell'; price: number; pnl: number | null; label: string | null; trade: string | null };

export type Series = { key: string; name: string; pane: number; color: string | null; points: { time: UTCTimestamp; value: number }[] };

// A zone over the candles (symfony-trading's ChartZone): between `low` and
// `high`, from `from` to `to` — on to the last candle while `to` is null —,
// its ground as solid as `opacity` says, the chart's own when null; zones of
// one kind share their `series`. A band (`band`) is a stretch of time: the
// whole height of the prices, whatever its two.
export type Zone = { series: string; from: UTCTimestamp; to: UTCTimestamp | null; low: number; high: number; label: string | null; color: string | null; opacity: number | null; band: boolean };

// A straight line over the candles (symfony-trading's ChartSegment): from
// `start` at `from` to `end` at `to` — a trend line —, its label at its end;
// segments of one kind share their `series`.
export type Segment = { series: string; from: UTCTimestamp; start: number; to: UTCTimestamp; end: number; label: string | null; color: string | null };

export type Layers = { candles: Candle[]; markers: Marker[]; series: Series[]; zones: Zone[]; segments: Segment[] };

export async function readMarketChartLayers(app: any, options: MarketChartSource, before: UTCTimestamp | null = null): Promise<Layers> {
  const client = app.getService('api').client;
  const query = {
    chart: options.source,
    ...(options.scope ? { scope: options.scope } : {}),
    ...(options.timeframe ? { timeframe: options.timeframe } : {}),
    ...(before !== null ? { to: new Date(before * 1000).toISOString() } : {}),
  };
  // The indicators asked with the series, the zones and the segments alone:
  // the candles and the trades know nothing of them; none asked, no zone nor
  // segment either.
  const drawn = (options.indicators ?? []).filter((indicator) => !indicator.hidden).map(({ id, type, parameters }) => ({ id, type, parameters }));
  const indicators = drawn.length ? { indicators: JSON.stringify(drawn) } : null;
  const [candles, markers, points, zones, segments] = await Promise.all([
    ...['candle', 'tradeMarker'].map((name) => client.getRepository(name).fetchList({ query }) as Promise<any[]>),
    client.getRepository('timeSeriesPoint').fetchList({ query: { ...query, ...(indicators ?? {}) } }) as Promise<any[]>,
    ...['chartZone', 'chartSegment'].map((name) => (indicators ? client.getRepository(name).fetchList({ query: { ...query, ...indicators } }) as Promise<any[]> : Promise.resolve([]))),
  ]);
  const read = (entity: any, name: string) => entity.getDataValue(name);

  return {
    candles: ascending(candles.map((candle) => ({
      time: read(candle, 'time') as UTCTimestamp,
      open: read(candle, 'open'),
      high: read(candle, 'high'),
      low: read(candle, 'low'),
      close: read(candle, 'close'),
      volume: read(candle, 'volume') ?? null,
    }))),
    markers: markers
      .map((marker) => ({
        time: read(marker, 'time') as UTCTimestamp,
        side: read(marker, 'side'),
        price: read(marker, 'price'),
        pnl: read(marker, 'pnl') ?? null,
        label: read(marker, 'label') ?? null,
        trade: read(marker, 'trade') ?? null,
      }))
      .sort((first, second) => first.time - second.time),
    series: seriesOf(points),
    zones: zones.map((zone) => ({
      series: read(zone, 'series'),
      from: read(zone, 'from') as UTCTimestamp,
      to: (read(zone, 'to') ?? null) as UTCTimestamp | null,
      low: read(zone, 'low'),
      high: read(zone, 'high'),
      label: read(zone, 'label') ?? null,
      color: read(zone, 'color') ?? null,
      opacity: read(zone, 'opacity') ?? null,
      band: read(zone, 'band') === true,
    })),
    segments: segments.map((segment) => ({
      series: read(segment, 'series'),
      from: read(segment, 'from') as UTCTimestamp,
      start: read(segment, 'start'),
      to: read(segment, 'to') as UTCTimestamp,
      end: read(segment, 'end'),
      label: read(segment, 'label') ?? null,
      color: read(segment, 'color') ?? null,
    })),
  };
}

// An older page and the layers held, one: the candles and each series'
// points in time order, a marker given twice — a provider giving all its
// markers with each page — kept once; a series' name, pane and colour the
// latest's.
export function mergeMarketChartLayers(older: Layers, held: Layers): Layers {
  const markerKey = (marker: Marker) => [marker.time, marker.side, marker.price, marker.trade ?? marker.label ?? ''].join('|');
  const markers = new Map<string, Marker>();
  [...older.markers, ...held.markers].forEach((marker) => markers.set(markerKey(marker), marker));

  const series = new Map<string, Series>();
  [...older.series, ...held.series].forEach((item) => {
    const known = series.get(item.key);
    series.set(item.key, { ...item, points: known ? [...known.points, ...item.points] : item.points });
  });

  // A zone given again with a page — standing across both — kept once, as
  // the latest page says it: still standing, or ended since.
  const zones = new Map<string, Zone>();
  [...older.zones, ...held.zones].forEach((zone) => zones.set([zone.series, zone.from, zone.low, zone.high].join('|'), zone));

  // A segment given again with a page kept once.
  const segments = new Map<string, Segment>();
  [...older.segments, ...held.segments].forEach((segment) => segments.set([segment.series, segment.from, segment.start, segment.to, segment.end].join('|'), segment));

  return {
    candles: ascending([...older.candles, ...held.candles]),
    markers: [...markers.values()].sort((first, second) => first.time - second.time),
    series: [...series.values()].map((item) => ({ ...item, points: ascending(item.points) })),
    zones: [...zones.values()].sort((first, second) => first.from - second.from),
    segments: [...segments.values()].sort((first, second) => first.from - second.from),
  };
}

// Points to series: one per key, with its label, pane and colour, its values
// in time order and without their gaps.
function seriesOf(points: any[]): Series[] {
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

// In strictly increasing time, as the chart requires: the last of
// two values at the same time kept.
function ascending<T extends { time: UTCTimestamp }>(items: T[]): T[] {
  const byTime = new Map<number, T>();
  items.forEach((item) => byTime.set(item.time, item));

  return [...byTime.values()].sort((first, second) => first.time - second.time);
}
