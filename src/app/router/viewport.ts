import { Breakpoints } from '@mui/material/styles';
import { MappedSlotConfig, SlotViewportConfig, ViewportRange } from './types';

/**
 * Device names usable wherever a breakpoint key is. They are ranges over the
 * theme's own breakpoints, so a theme that moves `sm` or `lg` moves these too.
 */
const DEVICE_QUERIES: Record<string, (breakpoints: Breakpoints) => string> = {
  mobile: (breakpoints) => breakpoints.down('sm'),
  tablet: (breakpoints) => breakpoints.between('sm', 'lg'),
  desktop: (breakpoints) => breakpoints.up('lg'),
};

const isSet = (value: unknown): boolean => value !== null && value !== undefined;

const toCondition = (mediaRule: string): string => mediaRule.replace(/^@media\s*/, '').trim();

const sizeToCondition = (size: string, breakpoints: Breakpoints): string | null => {
  const key = `${size}`.trim().toLowerCase();
  const themeKey = (breakpoints.keys as string[]).find((name) => name.toLowerCase() === key);
  if (themeKey) return toCondition(breakpoints.only(themeKey as Breakpoints['keys'][number]));
  const device = DEVICE_QUERIES[key];
  return device ? toCondition(device(breakpoints)) : null;
};

const rangeToConditions = ({ minWidth, maxWidth }: ViewportRange): string[] => {
  const conditions: string[] = [];
  if (Number.isFinite(minWidth)) conditions.push(`(min-width:${minWidth}px)`);
  // Fractional widths occur under browser zoom. Without the fraction a window
  // of 767.5px would match neither `maxWidth: 767` nor `minWidth: 768`.
  if (Number.isFinite(maxWidth)) conditions.push(`(max-width:${(maxWidth as number) + 0.95}px)`);
  return conditions;
};

/**
 * Media query for one viewport entry, or `null` when the entry names no usable
 * size. An entry without a condition never applies: the slot itself is already
 * the definition for "every other size", and treating a misspelt size as
 * "always" would replace the header everywhere.
 */
export const viewportMediaQuery = (
  entry: ViewportRange,
  breakpoints: Breakpoints,
): string | null => {
  const range = rangeToConditions(entry);
  const sizes = Array.isArray(entry.sizes) ? entry.sizes : [];
  if (sizes.length === 0) return range.length > 0 ? range.join(' and ') : null;

  const alternatives = sizes
    .map((size) => sizeToCondition(size, breakpoints))
    .filter((condition): condition is string => condition !== null)
    .map((condition) => [condition, ...range].join(' and '));

  return alternatives.length > 0 ? alternatives.join(', ') : null;
};

/**
 * Applies a viewport entry on top of its slot. GraphQL returns `null` for unset
 * fields, so `null` inherits. Props carry over only while the component stays
 * the same; one component's props are meaningless to another.
 */
export const applyViewport = (
  slot: MappedSlotConfig,
  entry?: SlotViewportConfig | null,
): MappedSlotConfig => {
  if (!entry) return slot;

  const replacesComponent = Boolean(entry.componentFqn) && entry.componentFqn !== slot.componentFqn;
  return {
    ...slot,
    show: isSet(entry.show) ? entry.show : slot.show,
    componentFqn: entry.componentFqn || slot.componentFqn,
    props: replacesComponent ? { ...entry.props } : { ...slot.props, ...entry.props },
    propsMap: replacesComponent ? entry.propsMap : (entry.propsMap || slot.propsMap),
  };
};
