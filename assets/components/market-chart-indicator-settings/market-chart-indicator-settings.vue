<script>
import { chartIndicatorName, chartIndicatorSet, chartIndicatorValue } from '../../js/Helper/ChartIndicator';

// The settings of one indicator on a chart (`indicator`, of a kind the
// application offers, `catalogue`), each a field: a number kept within its
// bounds, a choice among its own. The indicator told back whole at each
// change (`change`) — what its list holds is whoever holds it's to replace.
export default {
  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-market-chart-indicator-settings-market-chart-indicator-settings',

  emits: ['change'],

  props: {
    catalogue: { type: Array, default: () => [] },
    indicator: { type: Object, required: true },
  },

  computed: {
    kind() {
      return this.catalogue.find((kind) => kind.key === this.indicator.type) ?? null;
    },

    name() {
      return this.kind ? chartIndicatorName(this.kind, this.indicator) : '';
    },
  },

  methods: {
    valueOf(parameter) {
      return chartIndicatorValue(this.indicator, parameter);
    },

    set(parameter, raw) {
      const changed = chartIndicatorSet(this.indicator, parameter, raw);

      if (changed !== this.indicator) {
        this.$emit('change', changed);
      }
    },
  },
};
</script>
