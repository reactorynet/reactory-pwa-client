import { MenuDefinition, NavigationReactory } from './types';

const menus: MenuDefinition[] = [
  {
    target: 'top-center',
    entries: [
      {
        title: 'Women',
        link: '/women',
        items: [
          { title: 'Shoes', items: [{ title: 'Boots', link: '/women/boots' }, { title: 'Trainers', link: '/women/trainers' }] },
          { title: 'Clothing', items: [{ title: 'Coats', link: '/women/coats' }, { title: 'Dresses', link: '/women/dresses' }] },
        ],
      },
      { title: 'Men', link: '/men', items: [{ title: 'Shirts', link: '/men/shirts' }, { title: 'Jeans', link: '/men/jeans' }] },
      { title: 'Home', link: '/home' },
      { title: 'Sale', link: '/sale' },
    ],
  },
  { target: 'top-utility', entries: [{ title: 'Store finder', link: '/stores' }, { title: 'Help', link: '/help' }] },
  {
    target: 'top-actions',
    entries: [
      { title: 'Wishlist', icon: 'favorite_border', link: '/wishlist' },
      { title: 'Cart', icon: 'shopping_cart', link: '/cart' },
    ],
  },
  { target: 'top-right', entries: [{ title: 'Login', link: '/login' }] },
  {
    target: 'bottom-nav',
    entries: [
      { title: 'Shop', icon: 'storefront', link: '/women' },
      { title: 'Wishlist', icon: 'favorite_border', link: '/wishlist' },
      { title: 'Cart', icon: 'shopping_cart', link: '/cart' },
    ],
  },
  {
    target: 'footer',
    entries: [
      { title: 'Company', items: [{ title: 'About us', link: '/about' }, { title: 'Careers', link: 'https://example.com/jobs' }] },
      { title: 'Help', items: [{ title: 'Delivery', link: '/help/delivery' }, { title: 'Returns', link: '/help/returns' }] },
    ],
  },
  {
    target: 'footer-highlights',
    entries: [
      { title: 'Free delivery', icon: 'local_shipping' },
      { title: '30 day returns', icon: 'assignment_return' },
      { title: 'Secure payment', icon: 'lock' },
    ],
  },
  {
    target: 'footer-social',
    entries: [
      { title: 'Instagram', icon: 'instagram', link: 'https://example.com/instagram' },
      { title: 'YouTube', icon: 'youtube', link: 'https://example.com/youtube' },
    ],
  },
  { target: 'footer-legal', entries: [{ title: 'Privacy', link: '/privacy' }, { title: 'Terms', link: '/terms' }] },
];

/** Stand-in for the Reactory API in the header and footer stories. */
export const storyReactory: NavigationReactory = {
  $user: { applicationName: 'Example Store', menus, loggedIn: { roles: ['ANON'] } },
  i18n: { t: (key: string) => key },
  hasRole: () => true,
  isAnon: () => true,
  on: () => undefined,
  removeListener: () => undefined,
  emit: () => undefined,
};
