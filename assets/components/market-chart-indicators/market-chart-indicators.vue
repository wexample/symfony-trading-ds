<script>
import DsButton from '@wexample/symfony-design-system/components/button/button.vue';
import { floatingCompute } from '@wexample/symfony-design-system/js/Helper/FloatingHelper';
import { chartIndicatorCreate, chartIndicatorName, chartIndicatorSet, chartIndicatorValue } from '../../js/Helper/ChartIndicator';

// The indicators a reader adds to a market chart and takes off it, as on any
// trading screen, a field of a bar of its tools as a version's is
// (version-field): a select of the kinds to add — its face saying how many
// are on the chart —, and beside it, once there are some, a button opening a
// panel that lists them, each hidden for a while — its settings kept, not
// drawn —, set in place, its settings under it, or taken off. The kinds offered are the
// application's (`catalogue`: `{ key, label, overlay, parameters }`, each
// setting `{ key, label, kind, default, min, max, step, choices }`, `kind`
// `integer`, `decimal` or `choice`), what is on the chart whoever holds it
// says (`indicators`: `{ id, type, parameters, hidden }`), told back whole at each
// change (`change`) — what the chart reads its series with
// (MarketChartLayers' `ChartIndicator`).
export default {
  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-market-chart-indicators-market-chart-indicators',

  components: {
    DsButton,
  },

  emits: ['change'],

  props: {
    catalogue: { type: Array, default: () => [] },
    indicators: { type: Array, default: () => [] },
  },

  data() {
    return {
      // The one whose settings are open under it, by its id.
      editing: null,
    };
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
    // The panel opened in the top layer, out of whatever clips the bar, under
    // its button — the browser closing it on a click elsewhere.
    toggle() {
      const panel = this.$refs.panel;
      const button = this.$refs.anchor;

      if (!panel || !button) {
        return;
      }

      if (panel.matches(':popover-open')) {
        panel.hidePopover();

        return;
      }

      this.open();
    },

    open() {
      const panel = this.$refs.panel;

      if (panel && !panel.matches(':popover-open')) {
        panel.showPopover();
      }
      this.place();
    },

    place() {
      const panel = this.$refs.panel;
      const button = this.$refs.anchor;

      if (!panel?.matches(':popover-open') || !button) {
        return;
      }

      const at = floatingCompute(button.getBoundingClientRect(), { width: panel.offsetWidth, height: panel.offsetHeight }, { placement: 'bottom', align: 'start', offset: 4 });
      panel.style.left = `${at.left}px`;
      panel.style.top = `${at.top}px`;
    },

    // Added with its defaults, its settings open in the panel: what most
    // readers change first.
    add(key) {
      const kind = this.kinds[key];

      if (!kind) {
        return;
      }

      const item = chartIndicatorCreate(kind);

      this.editing = item.id;
      this.tell([...this.indicators, item]);
      this.$nextTick(() => this.open());
    },

    // The last one taken off, the panel goes with its button.
    remove(id) {
      const left = this.indicators.filter((item) => item.id !== id);

      if (!left.length) {
        this.$refs.panel?.hidePopover?.();
      }
      this.tell(left);
    },

    // Hidden, its settings kept for later; shown again as it was.
    hide(id) {
      this.tell(this.indicators.map((one) => (one.id === id ? { ...one, hidden: !one.hidden } : one)));
    },

    edit(id) {
      this.editing = this.editing === id ? null : id;
      this.$nextTick(() => this.place());
    },

    // A setting changed: a number kept within its bounds, as the
    // application would read it (ChartIndicator).
    set(item, parameter, raw) {
      const changed = chartIndicatorSet(item, parameter, raw);

      if (changed !== item) {
        this.tell(this.indicators.map((one) => (one.id === item.id ? changed : one)));
      }
    },

    valueOf(item, parameter) {
      return chartIndicatorValue(item, parameter);
    },

    nameOf(item) {
      return chartIndicatorName(this.kinds[item.type], item);
    },

    tell(indicators) {
      this.$emit('change', indicators);
      this.$nextTick(() => this.place());
    },
  },
};
</script>
