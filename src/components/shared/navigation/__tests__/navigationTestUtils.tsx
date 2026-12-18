import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ReactoryContext } from '@reactory/client-core/api/ApiProvider';
import { MenuDefinition } from '../types';

type Listener = (...args: unknown[]) => void;

export const SHOP_MENUS: MenuDefinition[] = [
  {
    target: 'top-center',
    entries: [
      {
        title: 'Women',
        link: '/women',
        items: [
          { title: 'Shoes', items: [{ title: 'Boots', link: '/women/boots' }, { title: 'Trainers', link: '/women/trainers' }] },
          { title: 'New in', link: '/women/new' },
        ],
      },
      { title: 'Sale', link: '/sale', items: [{ title: 'Last chance', link: '/sale/last' }] },
      { title: 'Gift cards', link: '/gift-cards' },
      { title: 'Back office', link: '/admin', roles: ['ADMIN'] },
    ],
  },
  { target: 'top-utility', entries: [{ title: 'Store finder', link: '/stores' }] },
  { target: 'top-actions', entries: [{ title: 'Cart', icon: 'shopping_cart', link: '/cart' }] },
  { target: 'top-right', entries: [{ title: 'My profile', link: '/profile' }, { title: 'Sign out', link: '/logout' }] },
  {
    target: 'bottom-nav',
    entries: [
      { title: 'Home', icon: 'home', link: '/' },
      { title: 'Basket', icon: 'shopping_cart', link: '/cart' },
    ],
  },
  {
    target: 'footer',
    entries: [
      { title: 'Help', items: [{ title: 'Delivery', link: '/help/delivery' }, { title: 'Chat', link: 'event://onOpenChat?from=footer' }] },
      { title: 'Careers', link: 'https://jobs.example.com' },
    ],
  },
  { target: 'footer-highlights', entries: [{ title: 'Free delivery', icon: 'local_shipping' }] },
  { target: 'footer-social', entries: [{ title: 'Instagram', icon: 'instagram', link: 'https://instagram.com/example' }] },
  { target: 'footer-legal', entries: [{ title: 'Privacy', link: '/privacy' }] },
];

export const createNavigationReactory = (
  { menus = SHOP_MENUS, roles = ['USER'] }: { menus?: MenuDefinition[]; roles?: string[] } = {},
) => {
  const listeners: Record<string, Listener[]> = {};
  const reactory: any = {
    $user: {
      applicationName: 'Example Shop',
      menus,
      loggedIn: { roles, user: { id: '1', firstName: 'Sam', lastName: 'Lee' } },
    },
    i18n: { t: (key: string) => key },
    isAnon: () => roles.includes('ANON'),
    hasRole: (required: string[], held: string[] = roles) => required.some((role) => held.includes(role)),
    on: (event: string, listener: Listener) => { listeners[event] = [...(listeners[event] || []), listener]; },
    removeListener: (event: string, listener: Listener) => {
      listeners[event] = (listeners[event] || []).filter((item) => item !== listener);
    },
    emit: jest.fn((event: string, payload?: unknown) => (listeners[event] || []).forEach((item) => item(payload))),
    getUser: () => reactory.$user,
  };
  return { reactory, listenerCount: () => Object.values(listeners).flat().length };
};

const LocationProbe = () => {
  const { pathname, search } = useLocation();
  return <output data-testid="location">{`${pathname}${search}`}</output>;
};

export const renderNavigation = (ui: React.ReactElement, reactory: any, path: string = '/') => render(
  <ReactoryContext.Provider value={reactory}>
    <MemoryRouter initialEntries={[path]}>
      {ui}
      <LocationProbe />
    </MemoryRouter>
  </ReactoryContext.Provider>,
);
