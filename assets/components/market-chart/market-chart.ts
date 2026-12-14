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
    this.el.querySelector('.market-chart--tools')?.addEventListener('click', this.onTool);
    // A colour scheme, a palette or a skin switched: drawn again in its colours.
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.listen(event, this.onRefresh));

    // Not awaited: a slow answer would hold the activation of the component.
    void this.chart.start({ wheel: this.options.fill });
  }

  protected async deactivateListeners(): Promise<void> {
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.forget(event, this.onRefresh));
    this.el.querySelector('.market-chart--tools')?.removeEventListener('click', this.onTool);
    this.chart?.destroy();
    this.chart = undefined;

    await super.deactivateListeners();
  }

  // A tool of the bar over the chart: a width of the candles, a drawing to
  // place, the drawings cleared, an indicator switched — its button saying
  // whether it is on.
  private onTool = (event: Event): void => {
    const button = (event.target as HTMLElement).closest<HTMLElement>('button');
    const chart = this.chart;

    if (!button || !chart) {
      return;
    }

    if (button.dataset.marketChartTimeframe) {
      void this.pickTimeframe(button.dataset.marketChartTimeframe);
    } else if (button.dataset.marketChartDraw) {
      chart.draw(button.dataset.marketChartDraw);
    } else if (button.dataset.marketChartClear !== undefined) {
      chart.clearDrawings();
    } else if (button.dataset.marketChartIndicator) {
      const on = chart.indicator(button.dataset.marketChartIndicator, button.dataset.onPrices === '1');
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };

  // A width of the candles picked: read again in place, its button pressed
  // alone, and the page's address saying it — a reload, a link shared, find
  // the same width.
  private async pickTimeframe(timeframe: string): Promise<void> {
    if (!this.chart || this.chart.timeframe === timeframe) {
      return;
    }

    this.el.querySelectorAll<HTMLElement>('[data-market-chart-timeframe]').forEach((other) => {
      other.setAttribute('aria-pressed', other.dataset.marketChartTimeframe === timeframe ? 'true' : 'false');
    });

    const url = new URL(window.location.href);
    url.searchParams.set('timeframe', timeframe);
    window.history.replaceState(window.history.state, '', url);

    await this.chart.setTimeframe(timeframe);
  }

  private onUsageChange = (): void => {
    this.chart?.redraw();
  };

  private onRefresh = (): void => {
    void this.chart?.refresh();
  };
}
