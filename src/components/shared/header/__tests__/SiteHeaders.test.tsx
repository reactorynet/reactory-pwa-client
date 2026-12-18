import React from 'react';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { installMatchMedia } from '@reactory/client-core/app/router/__tests__/matchMedia';
import { navigationBadges } from '../../navigation';
import { createNavigationReactory, renderNavigation } from '../../navigation/__tests__/navigationTestUtils';
import CommerceHeader from '../CommerceHeader';
import ContentHeader from '../ContentHeader';
import MobileBottomHeader from '../MobileBottomHeader';
import MobileDrawerHeader from '../MobileDrawerHeader';
import TabsHeader from '../TabsHeader';

const location = () => screen.getByTestId('location').textContent;

describe('site headers', () => {
  let media: ReturnType<typeof installMatchMedia>;

  beforeEach(() => { media = installMatchMedia(1280); });
  afterEach(() => {
    media.restore();
    navigationBadges.clear('/cart');
  });

  const HEADERS: Array<[string, React.ComponentType<any>]> = [
    ['ContentHeader', ContentHeader],
    ['CommerceHeader', CommerceHeader],
    ['TabsHeader', TabsHeader],
    ['MobileDrawerHeader', MobileDrawerHeader],
    ['MobileBottomHeader', MobileBottomHeader],
  ];

  describe.each(HEADERS)('%s', (_name, Header) => {
    it('follows onRouteChanged, which list widgets emit to navigate', () => {
      const { reactory } = createNavigationReactory();
      renderNavigation(<Header />, reactory);
      act(() => { reactory.emit('onRouteChanged', { path: '/orders/7' }); });
      expect(location()).toBe('/orders/7');
    });

    it('hides and shows on request', () => {
      const { reactory } = createNavigationReactory();
      renderNavigation(<Header />, reactory);
      expect(screen.getByRole('banner')).toBeInTheDocument();
      act(() => { reactory.emit('onHideMenu'); });
      expect(screen.queryByRole('banner')).toBeNull();
      act(() => { reactory.emit('onShowMenu'); });
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it('shows menus that arrive after it was mounted', () => {
      const { reactory } = createNavigationReactory({ menus: [] });
      renderNavigation(<Header />, reactory);
      expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
      act(() => {
        reactory.$user = {
          ...reactory.$user,
          menus: [{ target: 'top-right', entries: [{ title: 'My profile', link: '/profile' }] }],
        };
        reactory.emit('onApiStatusUpdate', {});
      });
      expect(screen.getByRole('button', { name: 'Account' })).toBeInTheDocument();
    });

    it('removes its listeners when it is unmounted', () => {
      const { reactory, listenerCount } = createNavigationReactory();
      const { unmount } = renderNavigation(<Header />, reactory);
      expect(listenerCount()).toBeGreaterThan(0);
      unmount();
      expect(listenerCount()).toBe(0);
    });
  });

  describe('on a wide screen', () => {
    it('links entries without children and hides what the role may not see', () => {
      renderNavigation(<CommerceHeader />, createNavigationReactory().reactory);
      const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
      expect(within(navigation).getByRole('link', { name: 'Gift cards' })).toHaveAttribute('href', '/gift-cards');
      expect(within(navigation).queryByText('Back office')).toBeNull();
    });

    it('opens nested entries as a dropdown that still offers the parent link', () => {
      renderNavigation(<ContentHeader />, createNavigationReactory().reactory);
      fireEvent.click(screen.getByRole('button', { name: 'Sale' }));
      const menu = screen.getByRole('menu');
      expect(within(menu).getByRole('menuitem', { name: 'Sale' })).toHaveAttribute('href', '/sale');
      fireEvent.click(within(menu).getByRole('menuitem', { name: 'Last chance' }));
      expect(location()).toBe('/sale/last');
    });

    it('opens two levels of entries as titled columns', () => {
      renderNavigation(<CommerceHeader />, createNavigationReactory().reactory);
      fireEvent.click(screen.getByRole('button', { name: 'Women' }));
      const panel = screen.getByRole('navigation', { name: 'Women' });
      expect(within(panel).getByText('Shoes')).toBeInTheDocument();
      expect(within(panel).getByRole('link', { name: 'New in' })).toBeInTheDocument();
      fireEvent.click(within(panel).getByRole('link', { name: 'Boots' }));
      expect(location()).toBe('/women/boots');
    });

    it('collects entries that do not fit under More', () => {
      renderNavigation(<ContentHeader maxItems={2} />, createNavigationReactory().reactory);
      expect(screen.queryByText('Gift cards')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'More' }));
      expect(screen.getByText('Gift cards')).toBeInTheDocument();
    });

    it('sends a search to the configured route only', () => {
      const { reactory } = createNavigationReactory();
      const { unmount } = renderNavigation(<CommerceHeader />, reactory);
      expect(screen.queryByRole('search')).toBeNull();
      unmount();

      renderNavigation(<CommerceHeader searchPath="/search?scope=products" searchParam="term" />, reactory);
      fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' red & blue ' } });
      fireEvent.submit(screen.getByRole('search'));
      expect(location()).toBe('/search?scope=products&term=red+%26+blue');
      expect(screen.getByRole('searchbox')).toHaveValue('red & blue');
    });

    it('shows a badge set by a plugin, also in the accessible name', () => {
      renderNavigation(<CommerceHeader />, createNavigationReactory().reactory);
      expect(screen.getByRole('link', { name: 'Cart' })).toBeInTheDocument();
      act(() => navigationBadges.set('/cart', 3));
      expect(screen.getByRole('link', { name: 'Cart (3)' })).toBeInTheDocument();
      act(() => navigationBadges.set('/cart', 0));
      expect(screen.getByRole('link', { name: 'Cart' })).toBeInTheDocument();
    });

    it('takes an area from another menu when its target is overridden', () => {
      const { reactory } = createNavigationReactory({
        menus: [
          { target: 'top-center', entries: [{ title: 'Company', link: '/company' }] },
          { target: 'shop-categories', entries: [{ title: 'Hats', link: '/hats' }] },
        ],
      });
      renderNavigation(<CommerceHeader targets={{ primary: 'shop-categories' }} />, reactory);
      expect(screen.getByRole('link', { name: 'Hats' })).toBeInTheDocument();
      expect(screen.queryByText('Company')).toBeNull();
    });

    it('shows the open section of TabsHeader as a second row', () => {
      renderNavigation(<TabsHeader />, createNavigationReactory().reactory, '/sale/last');
      expect(screen.getByRole('tab', { name: 'Sale' })).toHaveAttribute('aria-selected', 'true');
      const section = screen.getByRole('navigation', { name: 'Sale' });
      expect(within(section).getByRole('tab', { name: 'Last chance' })).toHaveAttribute('aria-selected', 'true');
    });
  });

  describe('on a small screen', () => {
    beforeEach(() => media.setWidth(390));

    it.each<[string, React.ComponentType<any>]>([
      ['ContentHeader', ContentHeader],
      ['CommerceHeader', CommerceHeader],
      ['MobileDrawerHeader', MobileDrawerHeader],
    ])('%s moves the navigation into a drawer that closes on use', async (_name, Header) => {
      renderNavigation(<Header />, createNavigationReactory().reactory);
      expect(screen.queryByText('Gift cards')).toBeNull();

      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      const drawer = screen.getByRole('navigation', { name: 'Main navigation' });
      expect(within(drawer).getByRole('link', { name: 'Store finder' })).toBeInTheDocument();
      expect(within(drawer).queryByText('Last chance')).toBeNull();
      fireEvent.click(within(drawer).getByRole('button', { name: 'Sale' }));
      fireEvent.click(within(drawer).getByRole('link', { name: 'Last chance' }));

      expect(location()).toBe('/sale/last');
      await waitFor(() => expect(screen.queryByText('Last chance')).toBeNull());
    });

    it('MobileBottomHeader keeps the rest of the menu one tap away', () => {
      renderNavigation(<MobileBottomHeader />, createNavigationReactory().reactory, '/cart');
      expect(screen.getByRole('link', { name: 'Basket' })).toHaveClass('Mui-selected');
      expect(screen.queryByText('Gift cards')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'More' }));
      expect(screen.getByRole('link', { name: 'Gift cards' })).toBeInTheDocument();
    });

    it.each<[string, React.ComponentType<any>, string]>([
      ['CommerceHeader', CommerceHeader, 'Open menu'],
      ['MobileDrawerHeader', MobileDrawerHeader, 'Open menu'],
      ['MobileBottomHeader', MobileBottomHeader, 'More'],
    ])('%s keeps icon actions in the bar and moves text actions to the menu', (_name, Header, opener) => {
      const { reactory } = createNavigationReactory({
        menus: [
          { target: 'left-nav', entries: [{ title: 'Orders', link: '/orders' }] },
          {
            target: 'top-actions',
            entries: [{ title: 'Subscribe', link: '/subscribe' }, { title: 'Cart', icon: 'shopping_cart', link: '/cart' }],
          },
        ],
      });
      renderNavigation(<Header />, reactory);
      expect(within(screen.getByRole('banner')).getByRole('link', { name: 'Cart' })).toBeInTheDocument();
      expect(screen.queryByText('Subscribe')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: opener }));
      expect(screen.getByRole('link', { name: 'Subscribe' })).toBeInTheDocument();
    });

    it('opens the side menu of the default header, while site headers open the site menu', () => {
      const { reactory } = createNavigationReactory({
        menus: [
          { target: 'top-center', entries: [{ title: 'Magazine', link: '/magazine' }] },
          { target: 'left-nav', entries: [{ title: 'Orders', link: '/orders' }] },
        ],
      });
      const { unmount } = renderNavigation(<MobileDrawerHeader />, reactory);
      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      expect(screen.getByRole('link', { name: 'Orders' })).toBeInTheDocument();
      unmount();

      renderNavigation(<ContentHeader />, reactory);
      fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
      expect(screen.getByRole('link', { name: 'Magazine' })).toBeInTheDocument();
    });

    it('gives an anonymous visitor one login button instead of a menu', () => {
      const { reactory } = createNavigationReactory({
        roles: ['ANON'],
        menus: [{
          target: 'top-right',
          entries: [
            { title: 'My profile', link: '/profile', roles: ['USER'] },
            { title: 'Login', link: '/login', roles: ['ANON'] },
          ],
        }],
      });
      renderNavigation(<MobileDrawerHeader />, reactory);
      expect(screen.getByRole('link', { name: 'Login' })).toHaveAttribute('href', '/login');
      expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
    });
  });
});

/**
 * CSS rules that style the element's generated class, media rules included,
 * without white space: emotion writes them through the CSS object model.
 */
const rulesFor = (element: Element): string[] => {
  const names = Array.from(element.classList).filter((name) => name.startsWith('css-'));
  return Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules).map((rule) => rule.cssText.replace(/\s+/g, '')))
    .filter((rule) => names.some((name) => rule.includes(`.${name}{`)));
};

describe('menu entry appearance in site headers', () => {
  let media: ReturnType<typeof installMatchMedia>;
  beforeEach(() => { media = installMatchMedia(1280); });
  afterEach(() => media.restore());

  const APPEARANCE_MENUS = [
    {
      target: 'top-actions',
      entries: [{
        title: 'Cart',
        icon: 'shopping_cart',
        image: '/images/cart.svg',
        link: '/cart',
        sx: { color: 'rgb(1, 2, 3)' },
        viewports: [{ sizes: ['mobile'], sx: { color: 'rgb(4, 5, 6)' } }],
      }],
    },
    {
      target: 'top-center',
      entries: [{ title: 'Sale', link: '/sale', sx: { color: 'rgb(7, 8, 9)' } }],
    },
  ];

  it('draws the picture in place of the icon, with the entry style and its screen-size style', () => {
    const { reactory } = createNavigationReactory({ menus: APPEARANCE_MENUS });
    renderNavigation(<ContentHeader />, reactory);

    const cart = screen.getByRole('link', { name: 'Cart' });
    expect(cart.querySelector('img')).toHaveAttribute('src', '/images/cart.svg');
    expect(within(cart).queryByText('shopping_cart')).toBeNull();

    const rules = rulesFor(cart);
    expect(rules.some((rule) => !rule.startsWith('@media') && rule.includes('color:rgb(1,2,3)'))).toBe(true);
    expect(rules.some((rule) => rule.startsWith('@media(max-width:599.95px)') && rule.includes('color:rgb(4,5,6)')))
      .toBe(true);
  });

  it('styles a text-only navigation entry without giving it an icon', () => {
    const { reactory } = createNavigationReactory({ menus: APPEARANCE_MENUS });
    renderNavigation(<ContentHeader />, reactory);

    const sale = screen.getByRole('link', { name: 'Sale' });
    expect(sale.querySelector('img, .material-icons')).toBeNull();
    expect(rulesFor(sale).some((rule) => rule.includes('color:rgb(7,8,9)'))).toBe(true);
  });
});
