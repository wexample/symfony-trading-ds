## What this package holds

The drawing side of `symfony-trading`: the market chart, drawn by [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (TradingView, Apache 2.0) from the three layers a `MarketChartProviderInterface` serves. Analytical charts — a heatmap, a distribution — stay with ECharts in `symfony-charts-ds`: each library on its own ground.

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
| `title` | drawn in a card so titled; none without it |
| `label` | its words for whoever cannot see it; the title by default |
| `height` | the height of the drawing, `28rem` by default (`--market-chart-height`) |
| `lazy` | false to draw at once rather than when scrolled to |
| `refresh` | the events of the page after which its layers are read again |
| `fill` | as high as what holds it — a zone, a `page--fill` —, no card round it; the wheel then zooms it |

The component reads the candles, the trade markers and the series points through their generated repositories, in parallel: the app's api client must register `symfony-trading`'s `generatedRepositories` and `generatedEntitySchemas`.

Colours come from the roles of the design system — the candles and closing markers in `--success-9` / `--error-9`, an opening marker and a series without colour in the accent, a series with one in its `--cat-<name>-9` — and follow a switch of colour scheme. The series drawn along are named in a legend over the drawing, at its top left, the pointer passing through it. A chart of series alone — an account's worth, no market under it — is drawn as well: the provider answers no candle, its series stand in pane 0.

Its engine is `MarketChart` (`js/Class/MarketChart.ts`), shared by the twig component and its vue twin (`<market-chart source scope timeframe :fill>`, emitting `drawn`). It exposes the library's chart (`api`), the candles' series (`candles`) and `onDrawn(listener)`, called after each drawing: what a page draws of its own — a zone over the prices, an indicator, a drawing tool — goes through Lightweight Charts' plugins there (primitives on a series or a pane, custom series).

## A table of markets

`market-table` (vue) is `symfony-trading`'s catalog as an entity table: searched by symbol and assets, narrowed by broker (`brokers`, `[{ value, label }]`, the filter shown from two), kind and listed — the listed ones only at first —, sorted and paged by the api, kept in the interface's state under `stateKey` (`markets`). `showUrl`, its `__id__` the market's id, makes the symbol lead to the application's page of it.

```twig
{{ vue(render_pass, '@WexampleSymfonyTradingDsBundle/components/market-table', {
    brokers: brokers|map(broker => { value: broker, label: broker }),
    showUrl: path('market_show', { id: placeholder })|replace({ (placeholder): '__id__' }),
}) }}
```

## Installing

The app depends on `lightweight-charts` (`^5`), which the component imports: `yarn add lightweight-charts`. Its attribution logo is off (`attributionLogo: false`): the application credits the library where its users read it — a link to https://www.tradingview.com/, in a footer —, as its licence then asks.
