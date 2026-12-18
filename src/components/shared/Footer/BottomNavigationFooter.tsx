import React from 'react';
import { BottomNavigationBar } from '../navigation/BottomNavigationBar';
import { PageScrollStyles } from '../navigation/PageScrollStyles';
import { NavigationLayoutProps } from '../navigation/types';
import { useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';

export interface BottomNavigationFooterProps extends NavigationLayoutProps {
  /** Most tabs to show, "More" included. */
  maxItems?: number;
}

/**
 * Tabs within thumb reach, as a footer. Pairs with any header on a small screen,
 * for example a shop header above and Home, Search, Cart and Account below.
 */
export const BottomNavigationFooter: React.FC<BottomNavigationFooterProps> = ({
  reactory: injected,
  maxItems,
  logo,
  title,
  homePath,
  targets,
  sx,
}) => {
  const reactory = useNavigationReactory(injected);
  const menus = useNavigationMenus(reactory, targets);

  return (
    <>
      <PageScrollStyles />
      <BottomNavigationBar
        reactory={reactory}
        items={menus('bottom')}
        menu={menus('menu')}
        maxItems={maxItems}
        position="sticky"
        logo={logo}
        title={title}
        homePath={homePath}
        sx={sx}
      />
    </>
  );
};

export default BottomNavigationFooter;
