<?php

namespace Wexample\SymfonyTradingDs\Twig;

use Twig\Environment;
use Twig\TwigFunction;
use Wexample\SymfonyDesignSystem\Twig\AbstractTemplateExtension;

/**
 * - `trade_side(side, { leverage, label, class })`: the side a position is
 *   taken on (`long`, `short`), a capsule in the trend's colour with its
 *   arrow, its leverage after it — `Long ×5`. Its word is the package's
 *   unless the page gives one (`label`).
 */
class TradeSideExtension extends AbstractTemplateExtension
{
    public function getFunctions(): array
    {
        return [
            new TwigFunction(
                'trade_side',
                function (
                    Environment $twig,
                    $context,
                    string $side,
                    array $options = []
                ): string {
                    return $this->renderComponent(
                        $twig,
                        $context,
                        '@WexampleSymfonyTradingDsBundle/components/trade-side',
                        [
                            'side' => 'short' === $side ? 'short' : 'long',
                            // At 1 nothing is borrowed: said only above it.
                            'leverage' => isset($options['leverage']) && $options['leverage'] > 1 ? $options['leverage'] : null,
                            'label' => $options['label'] ?? null,
                            'class' => $options['class'] ?? null,
                        ]
                    );
                },
                self::TEMPLATE_FUNCTION_OPTIONS
            ),
        ];
    }
}
