import React from 'react';
import { Badge, Box, Tab, Tabs, Toolbar } from '@mui/material';
import { AccountMenu } from '../navigation/AccountMenu';
import { ActionLinks } from '../navigation/ActionLinks';
import { hasIcon, NavigationIcon, withItemSx } from '../navigation/appearance';
import { useNavigationBadges } from '../navigation/badges';
import { Brand } from '../navigation/Brand';
import { HeaderBar } from '../navigation/HeaderBar';
import { HeaderControls } from '../navigation/HeaderControls';
import { navigationLabel } from '../navigation/labels';
import { SiteSearch } from '../navigation/SiteSearch';
import { NavigationHeaderProps, NavigationItem, NavigationReactory } from '../navigation/types';
import {
  useHeaderShell,
  useItemProps,
  useNavigationMenus,
  useNavigationReactory,
} from '../navigation/useNavigation';

interface TabRowProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
  label: string;
  isDense?: boolean;
}

const TabRow: React.FC<TabRowProps> = ({ reactory, items, label, isDense }) => {
  const badges = useNavigationBadges();
  const itemProps = useItemProps(reactory);
  const active = items.findIndex((item) => item.isActive);
  const height = isDense ? 36 : 44;

  return (
    <Box component="nav" aria-label={label}>
      <Tabs
        value={active >= 0 ? active : false}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        sx={{ minHeight: height }}
      >
        {items.map((item) => (
          <Tab
            key={item.id}
            label={item.title}
            iconPosition="start"
            icon={hasIcon(item) && !isDense ? (
              <Badge badgeContent={badges[item.path]} color="primary"><NavigationIcon item={item} /></Badge>
            ) : undefined}
            sx={withItemSx({ minHeight: height, textTransform: 'none', fontSize: isDense ? '0.8125rem' : undefined }, item)}
            {...itemProps(item)}
          />
        ))}
      </Tabs>
    </Box>
  );
};

/**
 * Header for a portal or a small application. Sections are tabs, and the entries
 * of the open section form a second row, so every page is one or two taps away
 * without opening a menu. The rows scroll sideways on a small screen.
 */
const TabsHeader: React.FC<NavigationHeaderProps> = ({
  reactory: injected,
  logo,
  title,
  homePath,
  targets,
  maxWidth = 'xl',
  sx,
  searchPath,
  searchParam,
  showLanguageSelector = true,
  showOrganizationSelector = true,
  showThemeToggle = true,
  showWhenEmbedded,
}) => {
  const reactory = useNavigationReactory(injected);
  const isVisible = useHeaderShell(reactory, showWhenEmbedded);
  const menus = useNavigationMenus(reactory, targets);

  if (!isVisible) return null;

  const sections = menus('menu');
  const openSection = sections.find((item) => item.isActive);

  return (
    <HeaderBar id="reactory_tabs_app_bar" maxWidth={maxWidth} sx={sx}>
      <Toolbar disableGutters variant="dense" sx={{ gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>
          <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} size="small" />
        </Box>
        {searchPath && (
          <Box sx={{ width: 240, display: { xs: 'none', sm: 'block' } }}>
            <SiteSearch reactory={reactory} searchPath={searchPath} searchParam={searchParam} />
          </Box>
        )}
        <HeaderControls
          reactory={reactory}
          showLanguageSelector={showLanguageSelector}
          showOrganizationSelector={showOrganizationSelector}
          showThemeToggle={showThemeToggle}
        />
        <ActionLinks reactory={reactory} items={menus('actions')} variant="icons" />
        <AccountMenu reactory={reactory} items={menus('account')} />
      </Toolbar>
      {searchPath && (
        <Box sx={{ display: { xs: 'block', sm: 'none' }, pb: 1 }}>
          <SiteSearch reactory={reactory} searchPath={searchPath} searchParam={searchParam} />
        </Box>
      )}
      {sections.length > 0 && (
        <TabRow reactory={reactory} items={sections} label={navigationLabel(reactory, 'main-navigation')} />
      )}
      {openSection && openSection.items.length > 0 && (
        <TabRow reactory={reactory} items={openSection.items} label={openSection.title} isDense />
      )}
    </HeaderBar>
  );
};

export default TabsHeader;
