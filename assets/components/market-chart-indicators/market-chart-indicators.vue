<script>
import DsButton from '@wexample/symfony-design-system/components/button/button.vue';
import { floatingCompute } from '@wexample/symfony-design-system/js/Helper/FloatingHelper';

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

      const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const parameters = Object.fromEntries(kind.parameters.map((parameter) => [parameter.key, parameter.default]));

      this.editing = id;
      this.tell([...this.indicators, { id, type: key, parameters }]);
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
    // application would read it.
    set(item, parameter, raw) {
      let value = raw;

      if (parameter.kind !== 'choice') {
        value = Number(raw);

        if (!Number.isFinite(value)) {
          return;
        }
        if (parameter.kind === 'integer') {
          value = Math.round(value);
        }
        if (parameter.min !== null && parameter.min !== undefined) {
          value = Math.max(parameter.min, value);
        }
        if (parameter.max !== null && parameter.max !== undefined) {
          value = Math.min(parameter.max, value);
        }
      }

      this.tell(this.indicators.map((one) => (one.id === item.id ? { ...one, parameters: { ...one.parameters, [parameter.key]: value } } : one)));
    },

    valueOf(item, parameter) {
      return item.parameters?.[parameter.key] ?? parameter.default;
    },

    // As the list names it: its kind, its numbers, its choices when not
    // their default, the width of its bars last — `RSI · 14, 4 h`.
    nameOf(item) {
      const kind = this.kinds[item.type];
      const last = (parameter) => (parameter.key === 'timeframe' ? 1 : 0);
      const shown = [...kind.parameters]
        .sort((first, second) => last(first) - last(second))
        .map((parameter) => {
          const value = this.valueOf(item, parameter);

          if (parameter.kind !== 'choice') {
            return String(value);
          }

          return value === parameter.default ? null : (parameter.choices.find((choice) => choice.value === value)?.label ?? value);
        })
        .filter((value) => value !== null);

      return [kind.label, shown.join(', ')].filter(Boolean).join(' · ');
    },

    tell(indicators) {
      this.$emit('change', indicators);
      this.$nextTick(() => this.place());
    },
  },
};
</script>
