import React from 'react';
import { Box, Icon, IconProps } from '@mui/material';
import { SxProps, Theme } from '@mui/material/styles';
import { viewportMediaQuery } from '../../../app/router/viewport';
import { MenuEntryAppearance, NavigationItem, NavigationItemSx } from './types';

/** Class of a menu entry's icon, so an entry's `sx` can style it. */
export const NAVIGATION_ICON_CLASS = 'ReactoryNavigation-icon';
/** Class of a menu entry's picture, so an entry's `sx` can style it. */
export const NAVIGATION_IMAGE_CLASS = 'ReactoryNavigation-image';

const WEB_SOURCE = /^(https?:)?\/\//i;
const IMAGE_DATA = /^data:image\/(png|gif|jpe?g|webp|avif|svg\+xml|x-icon|vnd\.microsoft\.icon)[;,]/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

/**
 * The picture address to use, or `null`. Web addresses, paths and image data
 * pass; other schemes do not, the same rule menu links follow.
 */
export const safeImageSource = (value?: string | null): string | null => {
  const source = (value || '').trim();
  if (source.length === 0) return null;
  if (WEB_SOURCE.test(source) || IMAGE_DATA.test(source)) return source;
  return ANY_SCHEME.test(source) ? null : source;
};

type StyleObject = Record<string, unknown>;

const isStyle = (value: unknown): value is StyleObject => (
  typeof value === 'object'
  && value !== null
  && !Array.isArray(value)
  && Object.keys(value).length > 0
);

/**
 * Doubles the class. Headers and themes style all their items at once with
 * rules such as `.list .item`, which would otherwise outrank one entry's style.
 */
const outranking = (style: StyleObject): StyleObject => ({ '&&': style });

/**
 * The `sx` parts for an entry: its own style, then one media rule per screen
 * size entry. Every matching rule applies, so a later one wins where two set the
 * same property, as in a style sheet.
 */
export const menuEntrySx = (entry: MenuEntryAppearance): NavigationItemSx => {
  const parts: NavigationItemSx = [];
  if (isStyle(entry.sx)) parts.push(outranking(entry.sx as StyleObject));

  (Array.isArray(entry.viewports) ? entry.viewports : []).forEach((viewport) => {
    if (!viewport || !isStyle(viewport.sx)) return;
    const style = outranking(viewport.sx as StyleObject);
    parts.push((theme: Theme) => {
      const query = viewportMediaQuery(viewport, theme.breakpoints);
      return query ? { [`@media ${query}`]: style } : {};
    });
  });

  return parts;
};

const toParts = (sx?: SxProps<Theme>): NavigationItemSx => {
  if (sx === undefined || sx === null) return [];
  return (Array.isArray(sx) ? sx : [sx]) as NavigationItemSx;
};

/** A component's own style followed by the item's, which wins where both set a property. */
export const withItemSx = (
  own: SxProps<Theme> | undefined,
  item: Pick<NavigationItem, 'sx'>,
): SxProps<Theme> => [...toParts(own), ...(item.sx || [])] as SxProps<Theme>;

/** Whether the item has something to show where an icon goes. */
export const hasIcon = (item: Pick<NavigationItem, 'icon' | 'image'>): boolean => Boolean(item.icon || item.image);

export interface NavigationIconProps {
  item: Pick<NavigationItem, 'icon' | 'image'>;
  color?: IconProps['color'];
}

/**
 * The item's picture, sized like an icon, or its icon. A picture that does not
 * load gives way to the icon.
 */
export const NavigationIcon: React.FC<NavigationIconProps> = ({ item, color }) => {
  const [failedImage, setFailedImage] = React.useState<string | null>(null);

  if (item.image && item.image !== failedImage) {
    return (
      <Box
        component="img"
        src={item.image}
        alt=""
        className={NAVIGATION_IMAGE_CLASS}
        onError={() => setFailedImage(item.image)}
        sx={{
          fontSize: (theme: Theme) => theme.typography.pxToRem(24),
          width: '1em',
          height: '1em',
          flexShrink: 0,
          objectFit: 'contain',
          display: 'inline-block',
        }}
      />
    );
  }

  return item.icon ? <Icon className={NAVIGATION_ICON_CLASS} color={color}>{item.icon}</Icon> : null;
};
