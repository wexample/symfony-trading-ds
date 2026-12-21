// What a chart's indicators are made of, read the same way by whatever lists,
// sets or draws them (market-chart-indicators, market-chart-indicator-list,
// market-chart-indicator-settings): a kind offered by the application
// (`ChartIndicatorKind`: `{ key, label, overlay, parameters }`, each setting
// `{ key, label, kind, default, min, max, step, choices }`, `kind` `integer`,
// `decimal` or `choice`) and one put on a chart (`ChartIndicatorItem`:
// `{ id, type, parameters, hidden }`) — what the chart reads its series with
// (MarketChartLayers' `ChartIndicator`).

export type ChartIndicatorParameter = {
  key: string;
  label: string;
  kind: 'integer' | 'decimal' | 'choice';
  default: string | number;
  min?: number | null;
  max?: number | null;
  step?: number | null;
  choices?: Array<{ value: string; label: string }>;
};

export type ChartIndicatorKind = {
  key: string;
  label: string;
  overlay?: boolean;
  parameters: ChartIndicatorParameter[];
};

export type ChartIndicatorItem = {
  id: string;
  type: string;
  parameters: Record<string, string | number>;
  hidden?: boolean;
};

// One of that kind, its settings at their defaults, an id of its own.
export function chartIndicatorCreate(kind: ChartIndicatorKind): ChartIndicatorItem {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return {
    id,
    type: kind.key,
    parameters: Object.fromEntries(kind.parameters.map((parameter) => [parameter.key, parameter.default])),
  };
}

// A setting's value, its default where it holds none.
export function chartIndicatorValue(item: ChartIndicatorItem, parameter: ChartIndicatorParameter): string | number {
  return item.parameters?.[parameter.key] ?? parameter.default;
}

// The item with that setting changed: a number kept within its bounds, as the
// application reads it; one that is no number, the item as it was.
export function chartIndicatorSet(item: ChartIndicatorItem, parameter: ChartIndicatorParameter, raw: string | number): ChartIndicatorItem {
  let value: string | number = raw;

  if (parameter.kind !== 'choice') {
    let number = Number(raw);

    if (!Number.isFinite(number)) {
      return item;
    }
    if (parameter.kind === 'integer') {
      number = Math.round(number);
    }
    if (parameter.min !== null && parameter.min !== undefined) {
      number = Math.max(parameter.min, number);
    }
    if (parameter.max !== null && parameter.max !== undefined) {
      number = Math.min(parameter.max, number);
    }
    value = number;
  }

  return { ...item, parameters: { ...item.parameters, [parameter.key]: value } };
}

// As a list names it: its kind, its numbers, its choices when not their
// default, the width of its bars last — `RSI · 14, 4 h`.
export function chartIndicatorName(kind: ChartIndicatorKind, item: ChartIndicatorItem): string {
  const last = (parameter: ChartIndicatorParameter) => (parameter.key === 'timeframe' ? 1 : 0);
  const shown = [...kind.parameters]
    .sort((first, second) => last(first) - last(second))
    .map((parameter) => {
      const value = chartIndicatorValue(item, parameter);

      if (parameter.kind !== 'choice') {
        return String(value);
      }

      return value === parameter.default ? null : (parameter.choices?.find((choice) => choice.value === value)?.label ?? String(value));
    })
    .filter((value) => value !== null);

  return [kind.label, shown.join(', ')].filter(Boolean).join(' · ');
}
