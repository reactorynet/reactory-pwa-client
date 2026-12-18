import React from 'react';
import { Box, Toolbar } from '@mui/material';
import { AccountMenu } from '../navigation/AccountMenu';
import { ActionLinks, splitCompactActions } from '../navigation/ActionLinks';
import { Brand } from '../navigation/Brand';
import { HeaderBar, MenuButton } from '../navigation/HeaderBar';
import { HeaderControls } from '../navigation/HeaderControls';
import { NavigationDrawer } from '../navigation/NavigationDrawer';
import { SiteSearch } from '../navigation/SiteSearch';
import { NavigationHeaderProps } from '../navigation/types';
import { useHeaderShell, useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';

/**
 * Compact header for phones: the bar holds the brand and the most used actions,
 * everything else lives in a drawer with full-size touch targets.
 */
const MobileDrawerHeader: React.FC<NavigationHeaderProps> = ({
  reactory: injected,
  logo,
  title,
  homePath,
  targets,
  maxWidth = false,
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
  const [isDrawerOpen, setDrawerOpen] = React.useState(false);
  const closeDrawer = () => setDrawerOpen(false);

  if (!isVisible) return null;

  const actions = splitCompactActions(menus('actions'));
  const brand = <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} size="small" />;

  return (
    <>
      <HeaderBar id="reactory_mobile_drawer_app_bar" maxWidth={maxWidth} sx={sx}>
        <Toolbar disableGutters variant="dense">
          <MenuButton reactory={reactory} onClick={() => setDrawerOpen(true)} />
          <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>{brand}</Box>
          <ActionLinks reactory={reactory} items={actions.bar} variant="icons" />
          <AccountMenu reactory={reactory} items={menus('account')} />
        </Toolbar>
      </HeaderBar>
      <NavigationDrawer
        reactory={reactory}
        open={isDrawerOpen}
        onClose={closeDrawer}
        heading={brand}
        groups={[menus('menu'), actions.menu, menus('utility')]}
        controls={(
          <HeaderControls
            reactory={reactory}
            showLanguageSelector={showLanguageSelector}
            showOrganizationSelector={showOrganizationSelector}
            showThemeToggle={showThemeToggle}
          />
        )}
      >
        {searchPath && (
          <SiteSearch reactory={reactory} searchPath={searchPath} searchParam={searchParam} onSearch={closeDrawer} />
        )}
      </NavigationDrawer>
    </>
  );
};

export default MobileDrawerHeader;
