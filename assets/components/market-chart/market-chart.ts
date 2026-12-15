import Component from '@wexample/symfony-loader/js/Class/Component';
import LazyActivationMixin from '@wexample/symfony-loader/js/Class/Mixins/LazyActivationMixin';
import { AssetsServiceEvents } from '@wexample/symfony-loader/js/Services/AssetsService';
import { uiStateGet, uiStateSet } from '@wexample/symfony-design-system/js/Helper/UiStateHelper';
import MarketChart, { type MarketChartSource, type TradeLayers } from '../../js/Class/MarketChart';

type MarketChartOptions = MarketChartSource & {
  lazy: boolean;
  // The events of the page after which its layers are read again.
  refresh: string[];
  // As high as what holds it: the wheel then zooms it.
  fill: boolean;
  // The width of a bar it opens at when the reader left nothing: narrower,
  // more of them in sight.
  barSpace?: number;
};

// What is drawn of the trades, one choice for every chart of the app — as
// the workshop's bar keeps its own.
const TRADE_LAYERS_KEY = 'ui.market_chart.trades';

const TRADE_LAYERS = ['labels', 'lines', 'zones'];

// How long the view is left to settle — a wheel turned notch by notch —
// before it is kept.
const KEEP_DELAY_MS = 600;

// The twig twin of the market chart (market_chart(), MarketChartExtension):
// MarketChart draws it; this starts it once seen, follows the page's colours
// and the events it is read again after. Its vue twin is market-chart.vue.
//
// What the reader leaves of it — the zoom, where they stood, what they drew
// — is kept for them (the interface's state, `ui.market_chart.<source>:<scope>`),
// one per chart and what it is about: a market's page opens where they left
// it, whatever page they came from.
export default class extends Component {
  // Given by market_chart(), merged in by the loader.
  declare public options: MarketChartOptions;

  public chart?: MarketChart;

  private keepTimer: number | null = null;

  // A chart is a library to start: it waits to be seen (`lazy: false` on a
  // call to draw it at once, at the top of a page).
  async init() {
    LazyActivationMixin.apply(this);
    await super.init();
  }

  protected async activateListeners(): Promise<void> {
    await super.activateListeners();

    const canvas = this.el.querySelector<HTMLElement>('.market-chart--canvas');

    if (!canvas) {
      return;
    }

    const words = { buy: 'Buy', sell: 'Sell', ...JSON.parse(canvas.dataset.words || '{}') };
    this.chart = new MarketChart(this.el, this.app, this.options, words);
    const layers = uiStateGet<Partial<TradeLayers>>(this.app, TRADE_LAYERS_KEY, {});
    this.chart.setTradeLayers(layers);
    this.toolbars().forEach((bar) => {
      bar.addEventListener('click', this.onTool);
      bar.addEventListener('button-menu:toggle', this.onLayer);
      // The menu says what is drawn, as the reader left it.
      bar.querySelectorAll<HTMLElement>('.button-menu--toggle[data-value]').forEach((item) => {
        if (!TRADE_LAYERS.includes(item.dataset.value ?? '')) {
          return;
        }

        const on = layers[item.dataset.value as keyof TradeLayers] ?? true;

        item.classList.toggle('is-checked', on);
        item.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
    // A colour scheme, a palette or a skin switched: drawn again in its colours.
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.listen(event, this.onRefresh));

    // Not awaited: a slow answer would hold the activation of the component.
    // Kept once shown: nothing is told while it is put back where it was.
    const chart = this.chart;
    void chart.start({ wheel: this.options.fill, state: uiStateGet(this.app, this.stateKey(), null), barSpace: this.options.barSpace }).then(() => {
      chart.listenState(this.onState);
    });
  }

  protected async deactivateListeners(): Promise<void> {
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.forget(event, this.onRefresh));
    this.toolbars().forEach((bar) => {
      bar.removeEventListener('click', this.onTool);
      bar.removeEventListener('button-menu:toggle', this.onLayer);
    });
    this.keep();
    this.chart?.destroy();
    this.chart = undefined;

    await super.deactivateListeners();
  }

  // A tool of the bar over the chart: a width of the candles, a drawing to
  // place, the drawings cleared, an indicator switched — its button saying
  // whether it is on.
  private onTool = (event: Event): void => {
    const target = event.target as HTMLElement;
    const width = target.closest<HTMLElement>('[data-market-chart-timeframe]');
    const button = target.closest<HTMLElement>('button');
    const chart = this.chart;

    if (!chart) {
      return;
    }

    // A width: its link followed in place rather than by loading the page.
    if (width) {
      event.preventDefault();
      void this.pickTimeframe(width.dataset.marketChartTimeframe!);

      return;
    }

    if (!button) {
      return;
    }

    if (button.dataset.marketChartZoom) {
      chart.zoom(button.dataset.marketChartZoom === '-1' ? -1 : 1);
    } else if (button.dataset.marketChartReset !== undefined) {
      chart.resetView();
    } else if (button.dataset.marketChartDraw) {
      chart.draw(button.dataset.marketChartDraw);
    } else if (button.dataset.marketChartClear !== undefined) {
      chart.clearDrawings();
    } else if (button.dataset.marketChartIndicator) {
      const on = chart.indicator(button.dataset.marketChartIndicator, button.dataset.onPrices === '1');
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  // A layer of the trades switched in the menu: drawn so at once, and so on
  // every chart from now on.
  private onLayer = (event: Event): void => {
    const { value, checked } = (event as CustomEvent<{ value: string | null; checked: boolean }>).detail;

    if (!this.chart || !value || !TRADE_LAYERS.includes(value)) {
      return;
    }

    const layers = { ...uiStateGet<Partial<TradeLayers>>(this.app, TRADE_LAYERS_KEY, {}), [value]: checked };
    this.chart.setTradeLayers(layers);
    uiStateSet(this.app, TRADE_LAYERS_KEY, layers);
  };

  // Where the reader's choices for this chart are kept: by its source and
  // what it is about.
  private stateKey(): string {
    return `ui.market_chart.${this.options.source}:${this.options.scope ?? ''}`;
  }

  // The reader zoomed, scrolled or drew: kept once it settles.
  private onState = (): void => {
    if (this.keepTimer !== null) {
      window.clearTimeout(this.keepTimer);
    }
    this.keepTimer = window.setTimeout(() => this.keep(), KEEP_DELAY_MS);
  };

  // What is waiting to be kept, kept now.
  private keep(): void {
    if (this.keepTimer === null || !this.chart) {
      return;
    }

    window.clearTimeout(this.keepTimer);
    this.keepTimer = null;
    uiStateSet(this.app, this.stateKey(), this.chart.state);
  }

  // A width of the candles picked: read again in place, its item the checked
  // one, and the page's address saying it — a reload, a link shared, find
  // the same width.
  private async pickTimeframe(timeframe: string): Promise<void> {
    if (!this.chart || this.chart.timeframe === timeframe) {
      return;
    }

    // The menu's face says the width now drawn, its item checked alone.
    this.toolbars().flatMap((bar) => [...bar.querySelectorAll<HTMLElement>('[data-market-chart-timeframe]')]).forEach((item) => {
      const current = item.dataset.marketChartTimeframe === timeframe;

      item.classList.toggle('is-checked', current);
      item.setAttribute('aria-checked', current ? 'true' : 'false');

      if (current) {
        const face = item.closest('.market-chart--timeframes')?.querySelector<HTMLElement>('.button-menu--label');

        if (face) {
          face.textContent = item.querySelector('.button-menu--item-label')?.textContent ?? timeframe;
        }
      }
    });


    const url = new URL(window.location.href);
    url.searchParams.set('timeframe', timeframe);
    window.history.replaceState(window.history.state, '', url);

    await this.chart.setTimeframe(timeframe);
  }

  // Its bars of tools: the one over it, and those a page draws elsewhere —
  // its own bar — naming it (`data-market-chart-for`, its `id`).
  private toolbars(): HTMLElement[] {
    const chart = this.el.matches('.market-chart') ? this.el : this.el.querySelector<HTMLElement>('.market-chart');
    const id = chart?.dataset.marketChartId;

    return [
      ...this.el.querySelectorAll<HTMLElement>('.market-chart--tools'),
      ...(id ? document.querySelectorAll<HTMLElement>(`[data-market-chart-for="${CSS.escape(id)}"]`) : []),
    ];
  }

  private onUsageChange = (): void => {
    this.chart?.redraw();
  };

  private onRefresh = (): void => {
    void this.chart?.refresh();
  };
}
