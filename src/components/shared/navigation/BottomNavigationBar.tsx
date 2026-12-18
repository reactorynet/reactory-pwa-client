import React from 'react';
import { Badge, BottomNavigation, BottomNavigationAction, Paper } from '@mui/material';
import MoreHorizIcon from '@mui/icons-material/MoreHoriz';
import { hasIcon, NavigationIcon, withItemSx } from './appearance';
import { useNavigationBadges } from './badges';
import { Brand } from './Brand';
import { navigationLabel } from './labels';
import { NavigationDrawer } from './NavigationDrawer';
import { NavigationItem, NavigationLayoutProps, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

export const BOTTOM_NAVIGATION_HEIGHT = 56;

const STICKY_TOP = `calc(100dvh - ${BOTTOM_NAVIGATION_HEIGHT}px - env(safe-area-inset-bottom))`;

const NO_SELECTION = -1;

export interface BottomNavigationBarProps extends Pick<NavigationLayoutProps, 'logo' | 'title' | 'homePath' | 'sx'> {
  reactory: NavigationReactory;
  items: NavigationItem[];
  /** The application's full menu, opened from "More". */
  menu: NavigationItem[];
  /** Most tabs to show, "More" included. */
  maxItems?: number;
  /** `fixed` floats over the page; `sticky` takes up space at its end. */
  position: 'fixed' | 'sticky';
}

/**
 * Splits the entries between the bar and the "More" sheet. "More" appears only
 * when it leads somewhere the bar does not.
 */
export const splitBottomNavigation = (
  items: NavigationItem[],
  menu: NavigationItem[],
  maxItems: number,
): { tabs: NavigationItem[]; sheet: NavigationItem[][] } => {
  const tabPaths = new Set(items.map((item) => item.path));
  const menuAddsSomething = menu.some((item) => !tabPaths.has(item.path) || item.items.length > 0);
  if (items.length <= maxItems && !menuAddsSomething) return { tabs: items, sheet: [] };

  const tabs = items.slice(0, maxItems - 1);
  const menuPaths = new Set(menu.map((item) => item.path));
  const overflow = items.slice(tabs.length).filter((item) => !menuPaths.has(item.path));
  return { tabs, sheet: [overflow, menu].filter((group) => group.length > 0) };
};

export const BottomNavigationBar: React.FC<BottomNavigationBarProps> = ({
  reactory,
  items,
  menu,
  maxItems = 5,
  position,
  logo,
  title,
  homePath,
  sx,
}) => {
  const [isSheetOpen, setSheetOpen] = React.useState(false);
  const badges = useNavigationBadges();
  const itemProps = useItemProps(reactory);
  const { tabs, sheet } = splitBottomNavigation(items, menu, maxItems);

  if (tabs.length === 0 && sheet.length === 0) return null;

  const hasMore = sheet.length > 0;
  const activeTab = tabs.findIndex((item) => item.isActive);
  const isInSheet = hasMore && sheet.some((group) => group.some((item) => item.isActive));
  const value = activeTab === NO_SELECTION && isInSheet ? tabs.length : activeTab;

  return (
    <>
      <Paper
        component="nav"
        square
        elevation={3}
        aria-label={navigationLabel(reactory, 'main-navigation')}
        sx={[
          {
            position,
            // Holds a sticky bar at the bottom of the window on a short page too.
            top: position === 'sticky' ? STICKY_TOP : undefined,
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 'appBar',
            pb: 'env(safe-area-inset-bottom)',
          },
          ...(Array.isArray(sx) ? sx : [sx]),
        ]}
      >
        <BottomNavigation showLabels value={value} sx={{ height: BOTTOM_NAVIGATION_HEIGHT }}>
          {tabs.map((item) => (
            <BottomNavigationAction
              key={item.id}
              label={item.title}
              icon={hasIcon(item) ? (
                <Badge badgeContent={badges[item.path]} color="primary"><NavigationIcon item={item} /></Badge>
              ) : undefined}
              sx={withItemSx({ minWidth: 0, px: 0.5 }, item)}
              {...itemProps(item)}
            />
          ))}
          {hasMore && (
            <BottomNavigationAction
              key="more"
              label={navigationLabel(reactory, 'more')}
              icon={<MoreHorizIcon />}
              aria-haspopup="dialog"
              aria-expanded={isSheetOpen}
              onClick={() => setSheetOpen(true)}
              sx={{ minWidth: 0, px: 0.5 }}
            />
          )}
        </BottomNavigation>
      </Paper>
      {hasMore && (
        <NavigationDrawer
          reactory={reactory}
          anchor="bottom"
          open={isSheetOpen}
          onClose={() => setSheetOpen(false)}
          heading={<Brand reactory={reactory} logo={logo} title={title} homePath={homePath} size="small" />}
          groups={sheet}
        />
      )}
    </>
  );
};
