import React from 'react';
import { Box, GlobalStyles, Toolbar } from '@mui/material';
import { AccountMenu } from '../navigation/AccountMenu';
import { ActionLinks, splitCompactActions } from '../navigation/ActionLinks';
import { BottomNavigationBar, BOTTOM_NAVIGATION_HEIGHT } from '../navigation/BottomNavigationBar';
import { Brand } from '../navigation/Brand';
import { HeaderBar } from '../navigation/HeaderBar';
import { HeaderControls } from '../navigation/HeaderControls';
import { NavigationHeaderProps } from '../navigation/types';
import { useHeaderShell, useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';

export interface MobileBottomHeaderProps extends NavigationHeaderProps {
  /** Most tabs to show, "More" included. */
  maxItems?: number;
}

/** The bar floats over the page, so the page needs room to scroll clear of it. */
const clearance = {
  '#reactory_paper_root': {
    paddingBottom: `calc(${BOTTOM_NAVIGATION_HEIGHT}px + env(safe-area-inset-bottom))`,
  },
};

/**
 * Application header for phones: a slim bar on top and tabs within thumb reach.
 * The tabs come from a `bottom-nav` menu, or from the side menu when there is
 * none; "More" opens the rest of the menu.
 */
const MobileBottomHeader: React.FC<MobileBottomHeaderProps> = ({
  reactory: injected,
  maxItems,
  logo,
  title,
  homePath,
  targets,
  maxWidth = false,
  sx,
  showLanguageSelector = true,
  showOrganizationSelector = true,
  showThemeToggle = true,
  showWhenEmbedded,
}) => {
  const reactory = useNavigationReactory(injected);
  const isVisible = useHeaderShell(reactory, showWhenEmbedded);
  const menus = useNavigationMenus(reactory, targets);

  if (!isVisible) return null;

  const actions = splitCompactActions(menus('actions'));

  return (
    <>
      <GlobalStyles styles={clearance} />
      <HeaderBar id="reactory_mobile_app_bar" maxWidth={maxWidth} sx={sx}>
        <Toolbar disableGutters variant="dense">
          <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>
            <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} size="small" />
          </Box>
          <HeaderControls
            reactory={reactory}
            showLanguageSelector={showLanguageSelector}
            showOrganizationSelector={showOrganizationSelector}
            showThemeToggle={showThemeToggle}
          />
          <ActionLinks reactory={reactory} items={actions.bar} variant="icons" />
          <AccountMenu reactory={reactory} items={menus('account')} />
        </Toolbar>
      </HeaderBar>
      <BottomNavigationBar
        reactory={reactory}
        items={menus('bottom')}
        menu={[...menus('menu'), ...actions.menu]}
        maxItems={maxItems}
        position="fixed"
        logo={logo}
        title={title}
        homePath={homePath}
      />
    </>
  );
};

export default MobileBottomHeader;
