import React from 'react';
import { Box, Toolbar, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { AccountMenu } from '../navigation/AccountMenu';
import { ActionLinks, splitCompactActions } from '../navigation/ActionLinks';
import { Brand } from '../navigation/Brand';
import { HeaderBar, MenuButton } from '../navigation/HeaderBar';
import { HeaderControls } from '../navigation/HeaderControls';
import { NavigationDrawer } from '../navigation/NavigationDrawer';
import { PrimaryNavigation } from '../navigation/PrimaryNavigation';
import { SiteSearch } from '../navigation/SiteSearch';
import { NavigationHeaderProps } from '../navigation/types';
import { useHeaderShell, useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';
import { UtilityBar } from '../navigation/UtilityBar';

export interface CommerceHeaderProps extends NavigationHeaderProps {
  /** Message in the strip above the header, such as a delivery offer. */
  announcement?: string;
  /** Categories shown before the rest move under "More". */
  maxItems?: number;
}

/**
 * Header for a shop: prominent search, cart and account on the first row and
 * product categories on the second. On a small screen the categories move into
 * a drawer and the search box gets a row of its own.
 */
const CommerceHeader: React.FC<CommerceHeaderProps> = ({
  reactory: injected,
  announcement,
  maxItems = 8,
  logo,
  title,
  homePath,
  targets,
  maxWidth = 'xl',
  sx,
  searchPath,
  searchParam,
  showLanguageSelector = true,
  showOrganizationSelector = false,
  showThemeToggle = false,
  showWhenEmbedded,
}) => {
  const reactory = useNavigationReactory(injected);
  const isVisible = useHeaderShell(reactory, showWhenEmbedded);
  const menus = useNavigationMenus(reactory, targets);
  const isWide = useMediaQuery(useTheme().breakpoints.up('md'));
  const [isDrawerOpen, setDrawerOpen] = React.useState(false);

  if (!isVisible) return null;

  const primary = menus('primary');
  const utility = menus('utility');
  const brand = <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} />;
  const search = searchPath
    ? <SiteSearch reactory={reactory} searchPath={searchPath} searchParam={searchParam} />
    : null;
  const controls = (
    <HeaderControls
      reactory={reactory}
      showLanguageSelector={showLanguageSelector}
      showOrganizationSelector={showOrganizationSelector}
      showThemeToggle={showThemeToggle}
    />
  );
  const account = <AccountMenu reactory={reactory} items={menus('account')} />;
  const actions = menus('actions');
  const compactActions = splitCompactActions(actions);

  return (
    <>
      <UtilityBar reactory={reactory} items={utility} announcement={announcement} maxWidth={maxWidth} />
      <HeaderBar id="reactory_commerce_app_bar" maxWidth={maxWidth} sx={sx}>
        {isWide ? (
          <>
            <Toolbar disableGutters sx={{ gap: 3 }}>
              {brand}
              <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                <Box sx={{ width: '100%', maxWidth: 640 }}>{search}</Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                {controls}
                {account}
                <ActionLinks reactory={reactory} items={actions} variant="icons" />
              </Box>
            </Toolbar>
            <PrimaryNavigation reactory={reactory} items={primary} maxItems={maxItems} />
          </>
        ) : (
          <>
            <Toolbar disableGutters variant="dense">
              <MenuButton reactory={reactory} onClick={() => setDrawerOpen(true)} />
              <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>{brand}</Box>
              {account}
              <ActionLinks reactory={reactory} items={compactActions.bar} variant="icons" />
            </Toolbar>
            {search && <Box sx={{ pb: 1 }}>{search}</Box>}
          </>
        )}
      </HeaderBar>
      {!isWide && (
        <NavigationDrawer
          reactory={reactory}
          open={isDrawerOpen}
          onClose={() => setDrawerOpen(false)}
          heading={brand}
          groups={[primary, compactActions.menu, utility]}
          controls={controls}
        />
      )}
    </>
  );
};

export default CommerceHeader;
