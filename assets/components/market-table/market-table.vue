<script>
import AbstractEntityTable from '@wexample/symfony-design-system/components/collection/table/abstract-entity-table/abstract-entity-table.vue';
import Market from '@wexample/symfony-trading/Entity/Market';

const T = 'WexampleSymfonyTradingDsBundle.components.market-table.market-table::';

// The kinds a market may be (symfony-remote-market-broker's MarketKind).
const KINDS = ['spot', 'perpetual', 'future', 'stock', 'forex', 'cfd'];

// What a market's asset may be (symfony-trading's AssetClass), and `none` for
// those the application has not classed yet.
const ASSET_CLASSES = ['crypto', 'stock', 'index', 'commodity', 'forex', 'rate', 'none'];

// The markets of symfony-trading's catalog (`_api/market/list`): searched by
// their symbol and assets, narrowed to brokers, kinds, asset classes and whether they are
// still listed — the listed ones only at first —, sorted and paged by the
// api; the reader finds the list as they left it (`stateKey`). A market
// leads to the application's page of it, when it has one (`showUrl`, its
// `__id__` the market's id).
export default {
  extends: AbstractEntityTable,

  template: '#vue-template-wexample-symfony-trading-ds-bundle-components-market-table-market-table',

  props: {
    // The brokers the catalog keeps, to narrow to: `[{ value, label }]`.
    brokers: { type: Array, default: () => [] },
    showUrl: { type: String, default: null },
    stateKey: { type: String, default: 'markets' }
  },

  data() {
    const t = (key) => this.trans(`${T}${key}`);

    return {
      pageLength: 50,
      // Thousands of markets, fifty a page: the pages above the rows as
      // below them, the next one at hand from either end.
      paginationPosition: 'both',
      searchable: true,
      searchPlaceholder: t('search'),
      showCount: true,
      emptyLabel: t('empty'),
      defaultSort: { key: 'symbol', direction: 'asc' },
      barFilters: [
        ...(this.brokers.length > 1 ? [{ key: 'broker', label: t('column.broker'), multiple: true, options: this.brokers }] : []),
        {
          key: 'kind',
          label: t('column.kind'),
          multiple: true,
          options: KINDS.map((kind) => ({ value: kind, label: t(`kind.${kind}`) }))
        },
        {
          key: 'assetClass',
          label: t('column.asset_class'),
          multiple: true,
          options: ASSET_CLASSES.map((assetClass) => ({ value: assetClass, label: t(`asset_class.${assetClass}`) }))
        },
        {
          key: 'listed',
          label: t('column.listed'),
          multiple: true,
          options: [
            { value: '1', label: t('listed.current') },
            { value: '0', label: t('listed.dropped') }
          ]
        }
      ],
      // What the brokers trade now; the ones they dropped, when asked.
      barFilterValues: { listed: ['1'] }
    };
  },

  methods: {
    getEntityClass() {
      return Market;
    },

    getStateKey() {
      return this.stateKey;
    },

    getColumnsConfiguration() {
      const t = (key) => this.trans(`${T}${key}`);

      return [
        {
          key: 'symbol',
          label: t('column.symbol'),
          cell: 'code',
          sortable: true,
          ...(this.showUrl ? { href: (row) => this.showUrl.replace('__id__', encodeURIComponent(row.id)) } : {})
        },
        { key: 'broker', label: t('column.broker'), sortable: true, secondary: true },
        { key: 'kind', label: t('column.kind'), sortable: true, format: (value) => t(`kind.${value}`) },
        { key: 'assetClass', label: t('column.asset_class'), sortable: true, format: (value) => (value ? t(`asset_class.${value}`) : null) },
        // The city a share is quoted in: whose days and hours it keeps, New
        // York's while nobody tells.
        {
          key: 'exchange',
          label: t('column.exchange'),
          sortable: true,
          secondary: true,
          format: (value, row) => (value ? t(`exchange.${value}`) : ['stock', 'index'].includes(row.assetClass) ? t('exchange_default') : null)
        },
        {
          key: 'baseAsset',
          label: t('column.pair'),
          sortable: true,
          secondary: true,
          format: (value, row) => `${value} / ${row.quoteAsset}`
        },
        {
          key: 'minNotional',
          label: t('column.min_notional'),
          align: 'right',
          secondary: true,
          // In the quote asset; none when the broker does not say — a zero
          // is a broker saying nothing, not an order of nothing.
          format: (value, row) => (Number(value) > 0 ? `${Number(value).toLocaleString()} ${row.quoteAsset}` : null)
        },
        {
          key: 'maxLeverage',
          label: t('column.leverage'),
          align: 'right',
          sortable: true,
          format: (value) => (value ? `×${value}` : null)
        },
        // Said of the ones dropped only: a mark on every listed row would
        // say the same thing on each.
        {
          key: 'listed',
          label: '',
          cell: 'status',
          align: 'center',
          format: (value) => (value ? null : { type: 'disabled', label: t('listed.dropped') })
        }
      ];
    }
  }
};
</script>
