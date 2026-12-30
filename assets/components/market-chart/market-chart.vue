<script>
import { AssetsServiceEvents } from '@wexample/symfony-loader/js/Services/AssetsService';
import MarketChart from '../../js/Class/MarketChart';

// The vue twin of the market chart (market-chart.ts): MarketChart draws it;
// this hands it its element and its source, follows the page's colours and
// the events it is read again after, and starts again on another source.
// `fill`: as high as what holds it — a zone of a workspace —, the wheel then
// zooming it, the page having nothing to scroll under it. `boundary`: a
// moment the chart is cut at (seconds since the epoch), a line the reader
// drags, the part before it shaded — `boundaryLabel` at its top —; let go,
// `boundary` is emitted with the moment it was left at. `facts`: a few lines
// laid over the chart at the foot of the prices — `{ label, value, tone }`,
// `tone` `up`, `down` or `warning` colouring the value —, in the chart's face: what a
// page says of what the chart shows. `tradeLayers`: what is drawn of the
// trades — `{ labels, lines, zones }`, each on unless false (MarketChart's
// `TradeLayers`). `indicators`: those the reader added — `{ id, type,
// parameters }` (MarketChartLayers' `ChartIndicator`), market-chart-indicators
// setting them —, drawn along its series, read again when they change. `drawn` is emitted once it is shown as it will stay — its
// bars, where the reader stood, their drawings —, what a page shows a
// spinner over until then. `state`: what a reader left of it — its view, their
// drawings (MarketChart's `MarketChartState`) —, the chart opening there;
// `state` is emitted with what it is now each time they zoom, scroll or
// draw — at every notch of the wheel: whoever keeps it waits for it to
// settle. `marks`: moments the page marks — `{ id, time, label, color }`
// (MarketChart's `MarketChartMark`) —, a line each, its title in a tag at its
// foot; its tag clicked, `mark` is emitted with its id, dragged, `mark-moved`
// with `{ id, time }`; `placeMark()` lets the reader place one with the pointer,
// resolved with the moment they clicked at (seconds), null when given up.
export default {
  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-market-chart-market-chart',

  emits: ['drawn', 'boundary', 'state', 'mark', 'mark-moved'],

  props: {
    // The market chart its layers are read as (symfony-trading's MarketChartProviderInterface).
    source: { type: String, required: true },
    scope: { type: String, default: null },
    // The name its legend shows, the market's; none, no title there.
    symbol: { type: String, default: null },
    timeframe: { type: String, default: null },
    // The events of the page after which its layers are read again.
    refresh: { type: Array, default: () => [] },
    fill: { type: Boolean, default: false },
    label: { type: String, default: null },
    boundary: { type: Number, default: null },
    boundaryLabel: { type: String, default: null },
    facts: { type: Array, default: () => [] },
    tradeLayers: { type: Object, default: null },
    indicators: { type: Array, default: null },
    state: { type: Object, default: null },
    marks: { type: Array, default: () => [] },
    // How wide a bar is drawn at first, in pixels — narrower, more of them in
    // sight: weeks of a portfolio rather than days of a market.
    barSpace: { type: Number, default: null },
  },

  data() {
    return {
      // Where the prices' pane ends, the facts laid at its foot.
      pricesBottom: null,
    };
  },

  // The library's chart lives outside vue's reactivity: a proxy around it
  // would slow every drawing, and nothing of the template reads it.
  created() {
    this.chart = null;
  },

  mounted() {
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.refresh.forEach((event) => this.app.services.events.listen(event, this.onRefresh));
    // The panes resized with the chart: the facts follow the prices' foot.
    this.resizing = new ResizeObserver(() => requestAnimationFrame(() => this.placeFacts()));
    this.resizing.observe(this.$el);
    void this.start();
  },

  beforeUnmount() {
    this.resizing?.disconnect();
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.refresh.forEach((event) => this.app.services.events.forget(event, this.onRefresh));
    this.chart?.destroy();
    this.chart = null;
  },

  watch: {
    source() {
      void this.start();
    },
    scope() {
      void this.start();
    },
    boundary() {
      this.drawBoundary();
    },
    boundaryLabel() {
      this.drawBoundary();
    },
    // Laid when they come, measured then: the prices' foot may have been
    // read before the panes were laid, and nothing moved since.
    facts(facts, before) {
      if (facts.length && !before?.length) {
        this.placeFacts();
      }
    },
    indicators: {
      deep: true,
      handler(indicators, before) {
        if (JSON.stringify(indicators ?? []) !== JSON.stringify(before ?? [])) {
          void this.chart?.setIndicators(indicators ?? []).then(() => this.placeFacts());
        }
      },
    },
    marks: {
      deep: true,
      handler() {
        this.drawMarks();
      },
    },
    tradeLayers: {
      deep: true,
      handler(layers) {
        this.chart?.setTradeLayers(layers ?? {});
      },
    },
    // Another width: read again in place, the drawings and indicators kept.
    timeframe(timeframe) {
      if (this.chart && timeframe) {
        void this.chart.setTimeframe(timeframe);
      } else {
        void this.start();
      }
    },
  },

  methods: {
    async start() {
      this.chart?.destroy();
      this.chart = new MarketChart(this.$el, this.app, {
        source: this.source,
        scope: this.scope,
        symbol: this.symbol,
        timeframe: this.timeframe,
        indicators: this.indicators ?? [],
      }, {
        buy: this.trans('@vue::word.buy'),
        sell: this.trans('@vue::word.sell'),
      });
      this.chart.setTradeLayers(this.tradeLayers ?? {});
      this.drawMarks();
      const chart = this.chart;
      // Each change told — a pane resized among them, the prices' foot moved
      // with it: the facts follow it.
      chart.listenState(() => {
        this.placeFacts();
        this.$emit('state', chart.state);
      });
      await chart.start({ wheel: this.fill, state: this.state, barSpace: this.barSpace ?? undefined });

      // Started again meanwhile — another market —: the new one says when.
      if (this.chart !== chart) {
        return;
      }

      this.drawBoundary();
      this.placeFacts();
      this.$emit('drawn', this.chart);
    },

    // Once the panes are laid — a series in a pane of its own shortens the
    // prices' —, the facts at the prices' foot.
    placeFacts() {
      requestAnimationFrame(() => {
        this.pricesBottom = this.chart?.pricesBottom ?? null;
      });
    },

    drawBoundary() {
      this.chart?.setBoundary(this.boundary, this.boundaryLabel, (timestamp) => this.$emit('boundary', timestamp));
    },

    drawMarks() {
      this.chart?.setMarks(this.marks ?? [], {
        onPick: (id) => this.$emit('mark', id),
        onMove: (id, time) => this.$emit('mark-moved', { id, time }),
      });
    },

    placeMark() {
      return this.chart?.placeMark() ?? Promise.resolve(null);
    },

    // The tools of a bar drawn elsewhere — a board's —, handed through
    // whoever holds the chart: a drawing to place, the drawings cleared,
    // a step closer or farther (`1`, `-1`), the view as it was at first.
    draw(tool) {
      this.chart?.draw(tool);
    },

    clearDrawings() {
      this.chart?.clearDrawings();
    },

    zoom(step) {
      this.chart?.zoom(step);
    },

    resetView() {
      this.chart?.resetView();
    },

    scrollTo(time) {
      this.chart?.scrollTo(time);
    },

    onUsageChange() {
      this.chart?.redraw();
      this.drawMarks();
    },

    async onRefresh() {
      await this.chart?.refresh();
      this.placeFacts();
    },
  },
};
</script>
