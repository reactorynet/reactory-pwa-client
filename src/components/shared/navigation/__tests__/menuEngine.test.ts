import { parseLink, resolveNavigation } from '../menuEngine';
import { resolveTargets } from '../targets';
import { MenuDefinition } from '../types';

const reactoryWith = (menus: MenuDefinition[], roles: string[] = ['USER']) => ({
  $user: { menus, loggedIn: { roles } },
  hasRole: (required: string[], held: string[] = []) => required.some((role) => held.includes(role)),
  i18n: { t: (key: string) => ({ 'menu.shoes': 'Skoene' }[key] || key) },
});

const titles = (items: Array<{ title: string }>) => items.map((item) => item.title);

describe('parseLink', () => {
  it('separates routes, web addresses, contact links and events', () => {
    expect(parseLink('/shoes?sort=new')).toEqual({ kind: 'internal', to: '/shoes?sort=new' });
    expect(parseLink('https://example.com')).toEqual({
      kind: 'external', href: 'https://example.com', newWindow: true,
    });
    expect(parseLink('mailto:help@example.com')).toEqual({
      kind: 'external', href: 'mailto:help@example.com', newWindow: false,
    });
    expect(parseLink('event://onOpenCart?source=header&count=2')).toEqual({
      kind: 'event', event: 'onOpenCart', params: { source: 'header', count: '2' },
    });
  });

  it('honours the external flag on a relative link', () => {
    expect(parseLink('/catalogue.pdf', true)).toMatchObject({ kind: 'external', newWindow: true });
  });

  it('refuses links that could run code', () => {
    expect(parseLink('javascript:alert(1)')).toEqual({ kind: 'none' });
    expect(parseLink(' JavaScript:alert(1)')).toEqual({ kind: 'none' });
    expect(parseLink('javascript:alert(1)', true)).toEqual({ kind: 'none' });
    expect(parseLink('data:text/html,x')).toEqual({ kind: 'none' });
  });

  it('treats a missing link as plain text', () => {
    expect(parseLink(null)).toEqual({ kind: 'none' });
    expect(parseLink('  ')).toEqual({ kind: 'none' });
  });
});

describe('resolveNavigation', () => {
  it('uses the first target that has something to show', () => {
    const reactory = reactoryWith([
      { target: 'left-nav', entries: [{ title: 'Side', link: '/side' }] },
      { target: 'top-center', entries: [{ title: 'Top', link: '/top' }] },
    ]);
    expect(titles(resolveNavigation(reactory, ['top-center', 'left-nav'], '/'))).toEqual(['Top']);
    expect(titles(resolveNavigation(reactory, ['absent', 'left-nav'], '/'))).toEqual(['Side']);
    expect(resolveNavigation(reactory, ['absent'], '/')).toEqual([]);
  });

  it('falls through a target whose entries the user may not see', () => {
    const reactory = reactoryWith([
      { target: 'top-center', entries: [{ title: 'Admin', link: '/admin', roles: ['ADMIN'] }] },
      { target: 'left-nav', entries: [{ title: 'Side', link: '/side' }] },
    ]);
    expect(titles(resolveNavigation(reactory, ['top-center', 'left-nav'], '/'))).toEqual(['Side']);
  });

  it('filters by role and enabled at every level and orders by ordinal', () => {
    const reactory = reactoryWith([
      {
        target: 'top-center',
        entries: [
          { ordinal: 3, title: 'Last', link: '/last', roles: [] },
          { ordinal: 1, title: 'First', link: '/first', roles: ['USER'], items: [
            { ordinal: 2, title: 'Visible', link: '/first/b' },
            { ordinal: 1, title: 'Hidden', link: '/first/a', roles: ['ADMIN'] },
          ] },
          { ordinal: 2, title: 'Disabled', link: '/off', enabled: false },
        ],
      },
      { target: 'top-center', enabled: false, entries: [{ title: 'Off', link: '/x' }] },
      { target: 'top-center', roles: ['ADMIN'], entries: [{ title: 'Admins', link: '/y' }] },
    ]);
    const items = resolveNavigation(reactory, ['top-center'], '/');
    expect(titles(items)).toEqual(['First', 'Last']);
    expect(titles(items[0].items)).toEqual(['Visible']);
  });

  it('translates titles', () => {
    const reactory = reactoryWith([{ target: 'top-center', entries: [{ title: 'menu.shoes', link: '/shoes' }] }]);
    expect(titles(resolveNavigation(reactory, ['top-center'], '/'))).toEqual(['Skoene']);
  });

  it('marks only the most specific branch as active', () => {
    const reactory = reactoryWith([{
      target: 'top-center',
      entries: [
        { title: 'Home', link: '/' },
        { title: 'Shop', link: '/shop' },
        { title: 'Sale', link: '/shop/sale', items: [{ title: 'Shoes', link: '/shop/sale/shoes' }] },
        { title: 'Shopping guide', link: '/shopping' },
      ],
    }]);
    const activeAt = (pathname: string) => titles(
      resolveNavigation(reactory, ['top-center'], pathname).filter((item) => item.isActive),
    );
    expect(activeAt('/')).toEqual(['Home']);
    expect(activeAt('/shop')).toEqual(['Shop']);
    expect(activeAt('/shop/hats')).toEqual(['Shop']);
    expect(activeAt('/shop/sale/shoes')).toEqual(['Sale']);
    expect(activeAt('/about')).toEqual([]);

    const sale = resolveNavigation(reactory, ['top-center'], '/shop/sale/shoes')[2];
    expect(sale.items[0].isActive).toBe(true);
  });
});

describe('resolveTargets', () => {
  it('uses the defaults until an area is overridden', () => {
    expect(resolveTargets('primary')).toEqual(['top-center', 'left-nav']);
    expect(resolveTargets('primary', { primary: 'shop-categories' })).toEqual(['shop-categories']);
    expect(resolveTargets('legal', { primary: 'shop-categories' })).toEqual(['footer-legal']);
  });
});
