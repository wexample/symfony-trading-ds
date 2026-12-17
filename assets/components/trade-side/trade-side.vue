<script>
// The vue twin of trade-side.html.twig: the side a position is taken on
// (`long`, `short`), its leverage after it when above 1 — `Long ×5`. Its
// word is the package's unless one is given (`label`); left out where the
// arrow says it alone (`iconOnly`), the word then its title.
export default {
  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-trade-side-trade-side',

  props: {
    side: { type: String, required: true },
    leverage: { type: Number, default: null },
    label: { type: String, default: null },
    iconOnly: { type: Boolean, default: false }
  },

  computed: {
    short() {
      return this.side === 'short';
    },

    word() {
      return this.label || this.trans(this.short ? '@vue::side.short' : '@vue::side.long');
    },

    // At 1 nothing is borrowed: said only above it.
    borrowed() {
      return this.leverage > 1 ? this.leverage : null;
    }
  }
};
</script>
