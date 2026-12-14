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

    this.chart = new MarketChart(this.el, this.app, this.options, {
      buy: 'Buy',
      sell: 'Sell',
      ...JSON.parse(canvas.dataset.words || '{}'),
    });
    // A colour scheme, a palette or a skin switched: drawn again in its colours.
    this.app.services.events.listen(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.listen(event, this.onRefresh));

    // Not awaited: a slow answer would hold the activation of the component.
    void this.chart.start({ wheel: this.options.fill });
  }

  protected async deactivateListeners(): Promise<void> {
    this.app.services.events.forget(AssetsServiceEvents.USAGE_CHANGE, this.onUsageChange);
    this.options.refresh?.forEach((event) => this.app.services.events.forget(event, this.onRefresh));
    this.chart?.destroy();
    this.chart = undefined;

    await super.deactivateListeners();
  }

  private onUsageChange = (): void => {
    this.chart?.redraw();
  };

  private onRefresh = (): void => {
    void this.chart?.refresh();
  };
}
