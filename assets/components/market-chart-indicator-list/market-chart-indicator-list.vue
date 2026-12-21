<script>
import DsButton from '@wexample/symfony-design-system/components/button/button.vue';
import { chartIndicatorCreate, chartIndicatorName } from '../../js/Helper/ChartIndicator';

// The indicators on a chart, listed for a zone of their own rather than a
// bar's panel (market-chart-indicators): the kinds to add in a select at the
// head, then each one on a line — its name picking it (`select`, its id),
// hidden for a while, its settings kept, or taken off. The one picked marked
// (`selected`). The kinds offered are the application's (`catalogue`), what
// is on the chart whoever holds it says (`indicators`), told back whole at
// each change (`change`); one added is picked at once — its settings are
// what most readers change first.
export default {
  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-market-chart-indicator-list-market-chart-indicator-list',

  components: {
    DsButton,
  },

  emits: ['change', 'select'],

  props: {
    catalogue: { type: Array, default: () => [] },
    indicators: { type: Array, default: () => [] },
    selected: { type: String, default: null },
  },

  computed: {
    kinds() {
      return Object.fromEntries(this.catalogue.map((kind) => [kind.key, kind]));
    },

    // What is on the chart and still offered: a kind gone from the
    // application is no longer listed.
    shown() {
      return this.indicators.filter((item) => this.kinds[item.type]);
    },
  },

  methods: {
    add(key) {
      const kind = this.kinds[key];

      if (!kind) {
        return;
      }

      const item = chartIndicatorCreate(kind);

      this.$emit('change', [...this.indicators, item]);
      this.$emit('select', item.id);
    },

    remove(id) {
      this.$emit('change', this.indicators.filter((item) => item.id !== id));

      if (this.selected === id) {
        this.$emit('select', null);
      }
    },

    // Hidden, its settings kept for later; shown again as it was.
    hide(id) {
      this.$emit('change', this.indicators.map((one) => (one.id === id ? { ...one, hidden: !one.hidden } : one)));
    },

    nameOf(item) {
      return chartIndicatorName(this.kinds[item.type], item);
    },
  },
};
</script>
