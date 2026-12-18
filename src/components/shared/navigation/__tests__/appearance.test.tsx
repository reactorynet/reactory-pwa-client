import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import {
  hasIcon,
  menuEntrySx,
  NAVIGATION_ICON_CLASS,
  NAVIGATION_IMAGE_CLASS,
  NavigationIcon,
  safeImageSource,
  withItemSx,
} from '../appearance';
import { resolveNavigation } from '../menuEngine';
import { createNavigationReactory } from './navigationTestUtils';

const theme = createTheme();

/** Evaluates `sx` parts the way MUI does: functions receive the theme. */
const evaluate = (parts: unknown[]) => parts.map((part) => (typeof part === 'function' ? part(theme) : part));

describe('safeImageSource', () => {
  it.each([
    'https://cdn.example.com/cart.png',
    '//cdn.example.com/cart.png',
    '/images/cart.svg',
    'images/cart.svg',
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/svg+xml,%3Csvg%3E%3C/svg%3E',
  ])('keeps %s', (source) => {
    expect(safeImageSource(`  ${source} `)).toBe(source);
  });

  it.each([
    'javascript:alert(1)',
    'JavaScript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '',
    '   ',
    null,
    undefined,
  ])('refuses %p', (source) => {
    expect(safeImageSource(source as string)).toBeNull();
  });
});

describe('menuEntrySx', () => {
  it('is empty for an entry without style', () => {
    expect(menuEntrySx({ icon: 'home' })).toEqual([]);
    expect(menuEntrySx({ sx: {}, viewports: [{ sizes: ['mobile'], sx: {} }] })).toEqual([]);
  });

  it('keeps the entry style first, then a media rule per screen-size entry, in order', () => {
    const parts = evaluate(menuEntrySx({
      sx: { color: 'primary.main' },
      viewports: [
        { sizes: ['mobile'], sx: { fontSize: 12 } },
        { minWidth: 600, maxWidth: 899, sx: { px: 1 } },
        { sizes: ['md', 'tablet'], sx: { fontWeight: 700 } },
      ],
    }));

    expect(parts).toEqual([
      { '&&': { color: 'primary.main' } },
      { '@media (max-width:599.95px)': { '&&': { fontSize: 12 } } },
      { '@media (min-width:600px) and (max-width:899.95px)': { '&&': { px: 1 } } },
      {
        '@media (min-width:900px) and (max-width:1199.95px), (min-width:600px) and (max-width:1199.95px)': {
          '&&': { fontWeight: 700 },
        },
      },
    ]);
  });

  it('drops a screen-size entry that names no usable size', () => {
    const parts = evaluate(menuEntrySx({ viewports: [{ sizes: ['phablet'], sx: { color: 'red' } }, { sx: { color: 'blue' } }] }));
    expect(parts).toEqual([{}, {}]);
  });
});

describe('withItemSx', () => {
  it('puts the item style after the component style so the item wins', () => {
    const item = { sx: menuEntrySx({ sx: { color: 'secondary.main' } }) };
    expect(withItemSx({ color: 'inherit', px: 1 }, item)).toEqual([
      { color: 'inherit', px: 1 },
      { '&&': { color: 'secondary.main' } },
    ]);
    expect(withItemSx([{ px: 1 }, { py: 1 }], item)).toEqual([{ px: 1 }, { py: 1 }, { '&&': { color: 'secondary.main' } }]);
    expect(withItemSx(undefined, { sx: [] })).toEqual([]);
  });
});

describe('NavigationIcon', () => {
  const renderIcon = (item: { icon: string | null; image: string | null }) => render(
    <ThemeProvider theme={theme}><NavigationIcon item={item} /></ThemeProvider>,
  );

  it('shows the picture in place of the icon', () => {
    const { container } = renderIcon({ icon: 'shopping_cart', image: '/images/cart.svg' });
    const image = container.querySelector(`img.${NAVIGATION_IMAGE_CLASS}`);
    expect(image).toHaveAttribute('src', '/images/cart.svg');
    expect(image).toHaveAttribute('alt', '');
    expect(screen.queryByText('shopping_cart')).toBeNull();
  });

  it('falls back to the icon when the picture does not load', () => {
    const { container } = renderIcon({ icon: 'shopping_cart', image: '/missing.png' });
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('shopping_cart')).toHaveClass(NAVIGATION_ICON_CLASS);
  });

  it('shows nothing without an icon or a picture', () => {
    const { container } = renderIcon({ icon: null, image: null });
    expect(container).toBeEmptyDOMElement();
    expect(hasIcon({ icon: null, image: null })).toBe(false);
    expect(hasIcon({ icon: null, image: '/a.png' })).toBe(true);
  });
});

describe('menu engine appearance', () => {
  it('resolves the picture and style of every entry, nested ones included', () => {
    const { reactory } = createNavigationReactory({
      menus: [{
        target: 'top-center',
        entries: [{
          title: 'Shop',
          image: 'javascript:alert(1)',
          sx: { color: 'error.main' },
          items: [{ title: 'Sale', link: '/sale', image: '/images/sale.png', viewports: [{ sizes: ['xs'], sx: { display: 'none' } }] }],
        }],
      }],
    });
    const [shop] = resolveNavigation(reactory, ['top-center'], '/');

    expect(shop.image).toBeNull();
    expect(shop.sx).toEqual([{ '&&': { color: 'error.main' } }]);
    expect(shop.items[0].image).toBe('/images/sale.png');
    expect(evaluate(shop.items[0].sx)).toEqual([
      { '@media (min-width:0px) and (max-width:599.95px)': { '&&': { display: 'none' } } },
    ]);
  });
});
