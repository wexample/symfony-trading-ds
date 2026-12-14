import Component from '@wexample/symfony-loader/js/Class/Component';
import LazyActivationMixin from '@wexample/symfony-loader/js/Class/Mixins/LazyActivationMixin';
import { AssetsServiceEvents } from '@wexample/symfony-loader/js/Services/AssetsService';
import MarketChart, { type MarketChartSource } from '../../js/Class/MarketChart';

type MarketChartOptions = MarketChartSource & {
  lazy: boolean;
  // The events of the page after which its layers are read again.
  refresh: string[];
  // As high as what holds it: the wheel then zooms it.
  fill: boolean;
};

// The twig twin of the market chart (market_chart(), MarketChartExtension):
// MarketChart draws it; this starts it once seen, follows the page's colours
// and the events it is read again after. Its vue twin is market-chart.vue.
export default class extends Component {
  // Given by market_chart(), merged in by the loader.
  declare public options: MarketChartOptions;

  public chart?: MarketChart;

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
    this.toolbars().forEach((bar) => bar.addEventListener('click', this.onTool));
    // A colour scheme, a palette or a skin switched: drawn again in its colours.
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.listen(event, this.onRefresh));

    // Not awaited: a slow answer would hold the activation of the component.
    void this.chart.start({ wheel: this.options.fill });
  }

  protected async deactivateListeners(): Promise<void> {
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.forget(event, this.onRefresh));
    this.toolbars().forEach((bar) => bar.removeEventListener('click', this.onTool));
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

    if (button.dataset.marketChartDraw) {
      chart.draw(button.dataset.marketChartDraw);
    } else if (button.dataset.marketChartClear !== undefined) {
      chart.clearDrawings();
    } else if (button.dataset.marketChartIndicator) {
      const on = chart.indicator(button.dataset.marketChartIndicator, button.dataset.onPrices === '1');
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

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
