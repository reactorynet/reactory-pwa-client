import React from 'react';
import { NavigationLayoutProps } from '../navigation/types';
import { useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';
import { LegalLine } from './FooterLinks';
import { FooterSurface } from './FooterSurface';

export interface MinimalFooterProps extends NavigationLayoutProps {
  copyright?: string;
}

/** One line with the copyright notice and legal links, for checkout, sign-in and landing pages. */
export const MinimalFooter: React.FC<MinimalFooterProps> = ({
  reactory: injected,
  title,
  targets,
  maxWidth,
  sx,
  copyright,
}) => {
  const reactory = useNavigationReactory(injected);
  const menus = useNavigationMenus(reactory, targets);

  return (
    <FooterSurface maxWidth={maxWidth} sx={sx}>
      <LegalLine reactory={reactory} items={menus('legal')} title={title} copyright={copyright} />
    </FooterSurface>
  );
};

export default MinimalFooter;
