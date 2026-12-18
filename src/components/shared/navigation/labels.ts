import { NavigationReactory } from './types';

const LABELS = {
  'open-menu': 'Open menu',
  'close-menu': 'Close menu',
  'main-navigation': 'Main navigation',
  'footer-navigation': 'Footer navigation',
  account: 'Account',
  more: 'More',
  search: 'Search',
  'dark-mode': 'Use dark mode',
  'light-mode': 'Use light mode',
  'payment-methods': 'Accepted payment methods',
  'rights-reserved': 'All rights reserved',
};

export type NavigationLabel = keyof typeof LABELS;

/**
 * Text the navigation components add themselves, for the active language.
 * English is the fallback for a bundle that predates these keys; i18next signals
 * a missing key by returning it, with or without its namespace.
 */
export const navigationLabel = (reactory: NavigationReactory, label: NavigationLabel): string => {
  const key = `reactory.navigation.${label}`;
  const translated = reactory.i18n?.t?.(`reactory:${key}`);
  return translated && !`${translated}`.endsWith(key) ? translated : LABELS[label];
};
