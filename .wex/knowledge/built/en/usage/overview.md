## What this package holds

The drawing side of `symfony-trading`: the market chart, drawn by [KLineCharts](https://github.com/klinecharts/KLineChart) (Apache 2.0, no mark of its own on the chart) from the three layers a `MarketChartProviderInterface` serves. Analytical charts — a heatmap, a distribution — stay with ECharts in `symfony-charts-ds`: each library on its own ground.

## A market chart

```twig
{{ market_chart('trial-market', {
    scope: trial.id,
    title: 'Price, trades and equity',
    lazy: false,
}) }}
```

| Option | |
|---|---|
| `scope` | what the chart is about, by its id, sent to the provider |
| `timeframe` | the width of the candles, for a provider offering several |
| `timeframes` | the widths the reader picks among, in a menu at the head of the chart's bar whose face says the one drawn: each a link to the page in that width, which the chart takes in place — read again without leaving the page, the drawings and indicators kept, the address saying the width (`?timeframe=`) |
| `title` | drawn in a card so titled; none without it |
| `label` | its words for whoever cannot see it; the title by default |
| `height` | the height of the drawing, `28rem` by default (`--market-chart-height`) |
| `lazy` | false to draw at once rather than when scrolled to |
| `refresh` | the events of the page after which its layers are read again |
| `fill` | as high as what holds it — a zone, a `page--fill` —, no card round it; the wheel then zooms it |
| `tools` | a bar over the chart, at its top right: drawings placed with the pointer — line, horizontal level, Fibonacci, zone —, the drawings cleared |
| `indicators` | with `tools`, the library's own indicators switched on and off in that bar — MA, Donchian, volume, distance to the average —; off by default, an application computing its own indicators would otherwise show two kinds no one tells apart |

A page wanting the tools in its own bar rather than over the chart names the chart (`id`) and draws them there: `market_chart_tools(id, { timeframe, timeframes, tools, indicators })` — the same bar, acting in place on the chart it names (`data-market-chart-for`), the chart drawn without them.

The component reads the candles, the trade markers and the series points through their generated repositories, in parallel: the app's api client must register `symfony-trading`'s `generatedRepositories` and `generatedEntitySchemas`.

Colours come from the roles of the design system — the candles and closing markers in `--success-9` / `--error-9`, an opening marker and a series without colour in the accent, a series with one in its `--cat-<name>-9` — and follow a switch of colour scheme. A trade whose two markers share a `trade` is drawn between them, under their annotations (`tradeSpan`): a ground from the entry to the exit, over the time it was held and between its two prices, and a dashed line from the one to the other, in the colour of what it made — several trades open at once each drawn on its own. Every text of the chart is in the page's face — its computed `font-family`, read again on each redrawing: a canvas inherits none, and the library's own default is no face a system has. The series drawn along are named, with their value under the pointer, at the head of their pane. A chart of series alone — an account's worth, no market under it — draws its first series of pane 0 as an area where the candles would be, the others as lines beside it.

Its engine is `MarketChart` (`js/Class/MarketChart.ts`), shared by the twig component and its vue twin (`<market-chart source scope timeframe :fill>`, emitting `drawn`). Its candles come a page at a time: the last ones, then — the reader scrolled back to the first one held — the page before it, asked with `to` (that candle's time) and merged with what is held (`mergeMarketChartLayers`), its trades and series with it, until a page brings no older candle; a chart read again reads back to where the reader stood. It exposes the library's chart (`api`), `draw(tool)`, `clearDrawings()`, `indicator(name, onPrices)` and `setBoundary(timestamp, label, onMove)`: a moment the chart is cut at, a line the reader drags, the part before it shaded (`timeBoundary`) — where a calculation starts —, `onMove` told the moment it was let go at; the vue twin takes it as `:boundary` (seconds) and `boundary-label`, and emits `boundary`. `setMarks(marks, { onPick, onMove })` draws moments a page marks — `{ id, time, label, color }` (`MarketChartMark`, seconds; `color` a category of the design system, a discreet grey without one), a dashed line each, its title in a tag at the foot of the prices (`chartMark`) —, `onPick` told the id of one clicked, `onMove` the id and moment of one dragged — by its tag alone, the line leaving the pointer to the chart, and from a few pixels on: a click whose hand trembled moves nothing; `placeMark()` lets the reader place one with the pointer, resolved with the moment they clicked at, null when given up; `scrollTo(time)` brings a moment into sight. The vue twin takes them as `:marks`, emits `mark` and `mark-moved` (`{ id, time }`), and exposes `placeMark()` and `scrollTo()`: what the marks stand for, and where they are kept, is the page's. The vue twin lays `:facts` over the chart at the foot of the prices — `{ label, value, tone }`, `tone` `up`, `down` or `warning` — in the face and size of its legend: what a page says of what the chart shows (`pricesBottom`, where the prices' pane ends). What a page draws of its own goes through the library's extension points, the way `js/KLine/tradingExtensions.ts` adds the package's: `registerOverlay` for a tool placed with the pointer — its points, its handles and its dragging the library's (`tradingZone`, a ground between two corners) —, `registerIndicator` for one computed from the bars, on the prices (`series: 'price'`, `DONCHIAN`) or in a pane of its own (`MA_DISTANCE`). A provider's series are drawn the same way, as indicators reading their values by timestamp (`MARKET_SERIES`).

The indicators a reader adds to a chart and takes off it, as on any trading screen, are the application's own, computed by its provider rather than in the browser — what is drawn is what its code reads. The vue twin takes them as `:indicators` — `{ id, type, parameters }` (`ChartIndicator`, `js/Class/MarketChartLayers.ts`) —, asks its series, its zones and its segments with them (`indicators`, JSON, symfony-trading's `AbstractMarketChartProvider::indicators()`) and reads again in place when they change (`setIndicators`). The zones (symfony-trading's `ChartZone`) are drawn over the prices as a light ground of their colour, without an edge, their label in their upper corner (`chartZone`, locked: no handle, no drag), on to the last candle while they stand. The segments (symfony-trading's `ChartSegment`) are straight lines over the prices in their colour, their label just past their end (`chartSegment`, locked as well) — a trend line. `<market-chart-indicators :catalogue :indicators @change>` is the bar's field that sets them, as a version's is: a select of the kinds the application gives (`catalogue`: `{ key, label, overlay, parameters }`) — picking one adds it, its face saying how many are on the chart —, and beside it, once there are some, a button opening a panel in the top layer that lists them — each hidden for a while behind its eye (`hidden`: its settings kept, not asked for), set in place, its settings under it (`integer`, `decimal` or `choice`, within their bounds), or taken off —; the whole list told back at each change for whoever holds it to keep.

The same, for a zone of its own rather than a bar's panel, in two: `<market-chart-indicator-list :catalogue :indicators :selected @change @select>` — the kinds to add in a select at its head, then each one on a line, its name picking it (`select`, its id; `null` once taken off), its eye hiding it, its cross taking it off; one added is picked at once — and `<market-chart-indicator-settings :catalogue :indicator @change>`, a field each of the settings of the one picked, the indicator told back whole at each change. The three read a kind and an item the same way through `js/Helper/ChartIndicator.ts` (`chartIndicatorCreate`, `chartIndicatorValue`, `chartIndicatorSet` — a number kept within its bounds —, `chartIndicatorName`, as a list names it: `RSI · 14, 4 h`).

## A table of markets

`market-table` (vue) is `symfony-trading`'s catalog as an entity table: searched by symbol and assets, narrowed by broker (`brokers`, `[{ value, label }]`, the filter shown from two), kind, asset class and listed — the listed ones only at first —, sorted and paged by the api, kept in the interface's state under `stateKey` (`markets`). `showUrl`, its `__id__` the market's id, makes the symbol lead to the application's page of it. Where a share is quoted is told by its city; a page naming an exchange takes the same words, `WexampleSymfonyTradingDsBundle.components.market-table.market-table::exchange.<code>`.

```twig
{{ vue(render_pass, '@WexampleSymfonyTradingDsBundle/components/market-table', {
    brokers: brokers|map(broker => { value: broker, label: broker }),
    showUrl: path('market_show', { id: placeholder })|replace({ (placeholder): '__id__' }),
}) }}
```

## Installing

The app depends on `klinecharts` (`^10`), which the component imports: `yarn add klinecharts`. Lightweight Charts drew it before; it was left for KLineCharts, whose tools come with their handling — placing, handles, dragging — and whose indicators register as easily as its drawings.
