import React from 'react';
import { LanguageSelector } from '../LanguageSelector';
import { OrganizationSelector } from '../Organization/components/OrganizationSelector';
import { ThemeToggle } from './ThemeToggle';
import { NavigationHeaderProps, NavigationReactory } from './types';

export interface HeaderControlsProps extends Pick<
  NavigationHeaderProps,
  'showLanguageSelector' | 'showOrganizationSelector' | 'showThemeToggle'
> {
  reactory: NavigationReactory;
}

/**
 * Preference controls. The language and organization selectors render nothing
 * when the user has no choice to make.
 */
export const HeaderControls: React.FC<HeaderControlsProps> = ({
  reactory,
  showLanguageSelector,
  showOrganizationSelector,
  showThemeToggle,
}) => (
  <>
    {showLanguageSelector && <LanguageSelector reactory={reactory as never} size="medium" />}
    {showOrganizationSelector && <OrganizationSelector reactory={reactory as never} size="medium" />}
    {showThemeToggle && <ThemeToggle reactory={reactory} />}
  </>
);
