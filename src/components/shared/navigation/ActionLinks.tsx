import React from 'react';
import { Badge, Button, IconButton, Tooltip } from '@mui/material';
import { hasIcon, NavigationIcon, withItemSx } from './appearance';
import { useNavigationBadges } from './badges';
import { NavigationItem, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

const MAX_COMPACT_ACTIONS = 2;

/**
 * Splits actions for a narrow bar. Text buttons would push the brand out, so only
 * the first icons stay and the others go to the menu.
 */
export const splitCompactActions = (
  items: NavigationItem[],
): { bar: NavigationItem[]; menu: NavigationItem[] } => {
  const bar = items.filter(hasIcon).slice(0, MAX_COMPACT_ACTIONS);
  return { bar, menu: items.filter((item) => !bar.includes(item)) };
};

export interface ActionLinksProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
  /** `icons` suits a cart or wishlist; `buttons` makes the last entry the call to action. */
  variant: 'icons' | 'buttons';
}

export const ActionLinks: React.FC<ActionLinksProps> = ({ reactory, items, variant }) => {
  const badges = useNavigationBadges();
  const itemProps = useItemProps(reactory);

  return (
    <>
      {items.map((item, index) => {
        const badge = badges[item.path];

        if (variant === 'icons' && hasIcon(item)) {
          return (
            <Tooltip key={item.id} title={item.title}>
              <IconButton
                color="inherit"
                aria-label={badge ? `${item.title} (${badge})` : item.title}
                sx={withItemSx(undefined, item)}
                {...itemProps(item)}
              >
                <Badge badgeContent={badge} color="primary">
                  <NavigationIcon item={item} />
                </Badge>
              </IconButton>
            </Tooltip>
          );
        }

        const isCallToAction = variant === 'buttons' && index === items.length - 1;
        return (
          <Button
            key={item.id}
            size="small"
            variant={isCallToAction ? 'contained' : 'text'}
            color={isCallToAction ? 'primary' : 'inherit'}
            startIcon={hasIcon(item) ? <NavigationIcon item={item} /> : undefined}
            sx={withItemSx({ flexShrink: 0, whiteSpace: 'nowrap' }, item)}
            {...itemProps(item)}
          >
            {item.title}
          </Button>
        );
      })}
    </>
  );
};
