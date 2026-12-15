<?php

namespace Wexample\SymfonyTradingDs\Twig;

use Twig\Environment;
use Twig\TwigFunction;
use Wexample\SymfonyDesignSystem\Twig\AbstractTemplateExtension;

/**
 * - `market_chart(source, { scope, symbol, timeframe, title, label, height, fill, tools, trades, indicators, bar_space, lazy, refresh })`: a
 *   market's candles drawn by KLineCharts, the trades marked on them
 *   and the series drawn along, all three read from the api as the layers of
 *   the market chart `source` (symfony-trading's MarketChartProviderInterface);
 *   the zoom, where the reader stood and their drawings kept for them.
 * - `market_chart_tools(for, { timeframe, timeframes, tools, trades, indicators, class })`:
 *   the bar of its tools drawn where the page wants it — its own bar —,
 *   acting in place on the chart whose `id` is `for`.
 */
class MarketChartExtension extends AbstractTemplateExtension
{
    public function getFunctions(): array
    {
        return [
            new TwigFunction(
                'market_chart',
                function (
                    Environment $twig,
                    $context,
                    string $source,
                    array $options = []
                ): string {
                    return $this->renderComponent(
                        $twig,
                        $context,
                        '@WexampleSymfonyTradingDsBundle/components/market-chart',
                        [
                            'height' => $options['height'] ?? null,
                            // The card it stands in, titled so; none without it.
                            'title' => $options['title'] ?? null,
                            'label' => $options['label'] ?? $options['title'] ?? null,
                            'class' => $options['class'] ?? null,
                            // As high as what holds it — a zone —, no card round it.
                            'fill' => (bool) ($options['fill'] ?? false),
                            // The reader's tools over the chart: the view, the drawings.
                            'tools' => (bool) ($options['tools'] ?? false),
                            // What is drawn of its trades chosen there: a chart marking some.
                            'trades' => (bool) ($options['trades'] ?? false),
                            // The library's own indicators beside them, switched on and off:
                            // asked for only, an application computing its own would show two
                            // kinds of lines no one tells apart.
                            'indicators' => (bool) ($options['indicators'] ?? false),
                            // The widths of the candles the reader picks among, over the chart:
                            // read again in place, the drawings and indicators kept.
                            'timeframes' => array_values((array) ($options['timeframes'] ?? [])),
                            'timeframe' => $options['timeframe'] ?? null,
                            // What a bar of tools drawn elsewhere — the page's —
                            // names it by (market_chart_tools()).
                            'id' => $options['id'] ?? null,
                        ],
                        [
                            'source' => $source,
                            // What the chart is about, by its id, for the provider.
                            'scope' => isset($options['scope']) ? (string) $options['scope'] : null,
                            // The name its legend shows, the market's; none, no title there.
                            'symbol' => $options['symbol'] ?? null,
                            // The width of its candles, for a provider offering several.
                            'timeframe' => $options['timeframe'] ?? null,
                            // False to draw at once rather than when scrolled to.
                            'lazy' => (bool) ($options['lazy'] ?? true),
                            // The events of the page after which its layers are read again.
                            'refresh' => array_values((array) ($options['refresh'] ?? [])),
                            // Filling its frame, the wheel zooms it: nothing to scroll under it.
                            'fill' => (bool) ($options['fill'] ?? false),
                            // The width of a bar it opens at, in pixels, the reader having
                            // left nothing; none, the library's.
                            'barSpace' => isset($options['bar_space']) ? (float) $options['bar_space'] : null,
                        ]
                    );
                },
                self::TEMPLATE_FUNCTION_OPTIONS
            ),
            new TwigFunction(
                'market_chart_tools',
                function (
                    Environment $twig,
                    $context,
                    ?string $for,
                    array $options = []
                ): string {
                    return $this->renderComponent(
                        $twig,
                        $context,
                        '@WexampleSymfonyTradingDsBundle/components/market-chart-tools',
                        [
                            // The chart it acts on, by its `id`; none when the
                            // chart draws it over itself.
                            'for' => $for,
                            'timeframe' => $options['timeframe'] ?? null,
                            'timeframes' => array_values((array) ($options['timeframes'] ?? [])),
                            'tools' => (bool) ($options['tools'] ?? false),
                            'trades' => (bool) ($options['trades'] ?? false),
                            'indicators' => (bool) ($options['indicators'] ?? false),
                            'floating' => (bool) ($options['floating'] ?? false),
                            'class' => $options['class'] ?? null,
                        ]
                    );
                },
                self::TEMPLATE_FUNCTION_OPTIONS
            ),
        ];
    }
}
