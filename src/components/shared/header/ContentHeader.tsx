import React from 'react';
import { Box, Toolbar, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { AccountMenu } from '../navigation/AccountMenu';
import { ActionLinks } from '../navigation/ActionLinks';
import { Brand } from '../navigation/Brand';
import { HeaderBar, MenuButton } from '../navigation/HeaderBar';
import { HeaderControls } from '../navigation/HeaderControls';
import { NavigationDrawer } from '../navigation/NavigationDrawer';
import { PrimaryNavigation } from '../navigation/PrimaryNavigation';
import { SiteSearch } from '../navigation/SiteSearch';
import { NavigationHeaderProps } from '../navigation/types';
import { useHeaderShell, useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';
import { UtilityBar } from '../navigation/UtilityBar';

export interface ContentHeaderProps extends NavigationHeaderProps {
  /** `inline` keeps the brand and links on one row; `centered` stacks them, as a magazine does. */
  layout?: 'inline' | 'centered';
  announcement?: string;
  /** Links shown before the rest move under "More". */
  maxItems?: number;
}

/** Header for marketing sites, blogs and documentation. */
const ContentHeader: React.FC<ContentHeaderProps> = ({
  reactory: injected,
  layout = 'inline',
  announcement,
  maxItems,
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
  const actions = menus('actions');
  const brand = <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} />;
  const account = <AccountMenu reactory={reactory} items={menus('account')} />;
  const search = searchPath
    ? <SiteSearch reactory={reactory} searchPath={searchPath} searchParam={searchParam} onSearch={() => setDrawerOpen(false)} />
    : null;
  const controls = (
    <HeaderControls
      reactory={reactory}
      showLanguageSelector={showLanguageSelector}
      showOrganizationSelector={showOrganizationSelector}
      showThemeToggle={showThemeToggle}
    />
  );

  const navigation = (
    <PrimaryNavigation
      reactory={reactory}
      items={primary}
      maxItems={maxItems}
      justify={layout === 'centered' ? 'center' : 'flex-start'}
    />
  );
  const trailing = (
    <>
      {controls}
      <ActionLinks reactory={reactory} items={actions} variant="buttons" />
      {account}
    </>
  );

  const renderWide = () => (layout === 'centered' ? (
    <>
      <Toolbar disableGutters sx={{ gap: 1 }}>
        <Box sx={{ flex: 1, display: 'flex' }}>
          <Box sx={{ width: '100%', maxWidth: 240 }}>{search}</Box>
        </Box>
        {brand}
        <Box sx={{ flex: 1, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1 }}>
          {trailing}
        </Box>
      </Toolbar>
      {navigation}
    </>
  ) : (
    <Toolbar disableGutters sx={{ gap: 2 }}>
      {brand}
      <Box sx={{ flex: 1, minWidth: 0 }}>{navigation}</Box>
      {search && <Box sx={{ width: 220, flexShrink: 0 }}>{search}</Box>}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>{trailing}</Box>
    </Toolbar>
  ));

  return (
    <>
      <UtilityBar reactory={reactory} items={utility} announcement={announcement} maxWidth={maxWidth} />
      <HeaderBar id="reactory_content_app_bar" maxWidth={maxWidth} sx={sx}>
        {isWide ? renderWide() : (
          <Toolbar disableGutters variant="dense" sx={{ gap: 1 }}>
            <MenuButton reactory={reactory} onClick={() => setDrawerOpen(true)} />
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>{brand}</Box>
            {account}
          </Toolbar>
        )}
      </HeaderBar>
      {!isWide && (
        <NavigationDrawer
          reactory={reactory}
          open={isDrawerOpen}
          onClose={() => setDrawerOpen(false)}
          heading={brand}
          groups={[primary, actions, utility]}
          controls={controls}
        >
          {search}
        </NavigationDrawer>
      )}
    </>
  );
};

export default ContentHeader;
