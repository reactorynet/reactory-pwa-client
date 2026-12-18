# Headers and footers

How a page gets its header and footer, which ones are built in, and how their
links are filled from menus.

## Which header is shown

For each route, the first of these that applies:

1. The route's own `header`.
2. The application's `navigation_components` setting.
3. The default header (`reactory.DefaultHeader@1.0.0`).

`footer` works the same way and ends at `reactory.Footer@1.0.0`. At every step, a
matching `viewports` entry is applied first. `show: false` renders nothing.

## Binding to the viewport size

```ts
{
  key: 'shop',
  path: '/shop',
  header: {
    componentFqn: 'reactory.CommerceHeader@1.0.0',
    props: { searchPath: '/shop/search' },
  },
  footer: {
    componentFqn: 'reactory.CommerceFooter@1.0.0',
    viewports: [
      { sizes: ['mobile'], componentFqn: 'reactory.BottomNavigationFooter@1.0.0' },
      { sizes: ['tablet'], componentFqn: 'reactory.MinimalFooter@1.0.0' },
    ],
  },
}
```

- The first entry that matches is used. Every other size gets the slot itself.
- `sizes` takes theme breakpoint keys (`xs` to `xl`) or `mobile` (below `sm`),
  `tablet` (`sm` up to `lg`) and `desktop` (`lg` and wider).
- `minWidth` and `maxWidth` are inclusive pixels. With `sizes`, both must hold.
- An entry without a usable size never applies.
- Fields left out are taken from the slot. `props` merge while the component stays
  the same and are replaced when the entry names another component.
- A slot without a `componentFqn` keeps the default for sizes it does not bind, so
  one entry is enough to change the phone header only.

The header is swapped when the window crosses a boundary, without a reload.

### For the whole application

Add a setting to the client configuration. `navigation_components/<MODE>` replaces
it for one server mode.

```ts
settings: [
  {
    name: 'navigation_components',
    data: [
      {
        contextType: 'header',
        viewports: [{ sizes: ['mobile'], componentFqn: 'reactory.MobileBottomHeader@1.0.0' }],
      },
      { contextType: 'footer', viewports: [{ sizes: ['mobile'], show: false }] },
    ],
  },
]
```

Here `componentProps` and `componentPropertyMap` are the names for `props` and
`propsMap`. Inside `viewports` the names are the same as on a route.

## Built-in headers

| Component | Use | On a small screen |
| --- | --- | --- |
| `reactory.DefaultHeader` | Applications. Side drawer, developer tools. | Unchanged |
| `reactory.MobileBottomHeader` | Replaces the default header on phones. Slim bar, bottom tabs, "More". | Made for it |
| `reactory.MobileDrawerHeader` | Replaces the default header on phones. Slim bar, touch drawer. | Made for it |
| `reactory.ContentHeader` | Marketing, blog, documentation. Dropdowns, call to action. `layout: 'centered'` stacks it. | Links move to a drawer |
| `reactory.CommerceHeader` | Shops. Search, account, cart, category row, announcement. | Categories move to a drawer, search gets its own row |
| `reactory.TabsHeader` | Portals. Sections as tabs, the open section below. | Tabs scroll sideways |
| `reactory.MinimalHeader` | Application name only. | Unchanged |

Only `DefaultHeader` offers the workflow commander, the cache control and the
development mode switches.

## Built-in footers

| Component | Use |
| --- | --- |
| `reactory.Footer` | Default. "Powered by", floating. |
| `reactory.ContentFooter` | Brand, link columns, social and legal links. |
| `reactory.CommerceFooter` | Service promises, link columns that fold up on phones, payment methods. |
| `reactory.MinimalFooter` | Copyright and legal links on one line. |
| `reactory.BottomNavigationFooter` | Bottom tabs, below any header. |

## Links come from menus

Each area of a header or footer reads the menus with a certain `target`. The first
target with an entry the user may see is used.

| Area | Menu targets | Where |
| --- | --- | --- |
| `menu` | `left-nav`, `top-center` | Drawer, tabs and "More" of the application headers |
| `primary` | `top-center`, `left-nav` | Main links of the site headers |
| `utility` | `top-utility` | Strip above a site header |
| `actions` | `top-actions` | Call to action, cart, wishlist |
| `account` | `top-right` | Account menu |
| `bottom` | `bottom-nav`, `left-nav` | Bottom tabs |
| `footer` | `footer` | Link columns; an entry with `items` is a column |
| `highlights` | `footer-highlights` | Service promises; a link is optional |
| `social` | `footer-social` | `icon` names the network, e.g. `instagram` |
| `legal` | `footer-legal` | Privacy, terms |

`props.targets` points an area at another menu, so sections of one application can
have their own navigation: `targets: { primary: 'shop-categories' }`. An empty list
hides the area.

- Entries are filtered by `roles` and `enabled`, sorted by `ordinal` and translated.
  An entry without roles is visible to everyone.
- Links may be a route, a web address, `mailto:`, `tel:`, `sms:` or
  `event://name?key=value`, which raises that event on the Reactory API. Other
  schemes are ignored.
- `featureFlags` on menus are not evaluated.

## How a menu entry looks

Three fields on an entry change how it is drawn, in every header and footer above
and in the default header's side and account menus. They can be set in the menu
editor on the application page.

| Field | Meaning |
| --- | --- |
| `image` | Picture shown in place of the icon, at the icon's size. A web address, a path on the site, or a `data:image/...` address; other schemes are ignored. If it does not load, the icon is shown. |
| `sx` | MUI `sx` style for the entry, applied over the style of the part that draws it. Theme values such as `primary.main` work. |
| `viewports` | Styles for some screen sizes, added over `sx`: `sizes`, `minWidth` and `maxWidth` as for slots, plus `sx`. |

```json
{
  "title": "Cart",
  "link": "/cart",
  "icon": "shopping_cart",
  "image": "https://cdn.example.com/icons/cart.svg",
  "sx": { "color": "secondary.main", "fontWeight": 700 },
  "viewports": [
    { "sizes": ["mobile"], "sx": { "& .ReactoryNavigation-image": { "width": 20, "height": 20 } } },
    { "minWidth": 1600, "sx": { "px": 3 } }
  ]
}
```

- A picture appears only where icons do: the main navigation's top row and the
  footer's text links stay text only. Use `sx` there.
- Unlike slot viewports, every matching entry applies, in order, so a later entry
  wins where two set the same property. An entry with no usable size never applies.
- The icon and picture carry the classes `ReactoryNavigation-icon` and
  `ReactoryNavigation-image`, so an entry's style can reach them.
- `{ "display": "none" }` in a viewport hides an entry at that size. The bottom
  tabs count it anyway, so remove it from the `bottom-nav` menu instead.

## Common props

| Prop | Meaning |
| --- | --- |
| `logo`, `title`, `homePath` | Brand. The application avatar and name by default |
| `targets` | Menu target per area |
| `searchPath`, `searchParam` | Results route. Without `searchPath` there is no search box |
| `maxWidth`, `sx` | Content width and style overrides |
| `showLanguageSelector`, `showOrganizationSelector`, `showThemeToggle` | Preference controls |
| `showWhenEmbedded` | Headers hide inside an iframe unless this is set |

## Badges

A plugin sets a counter on a menu entry by its link. It is shown wherever that
entry appears and survives route and size changes.

```ts
const badges = reactory.getComponent('reactory.NavigationBadges@1.0.0');
badges.set('/cart', 3);
badges.clear('/cart');
```

## Writing another header

Register a component and use its FQN in a slot. Use `useHeaderShell` from
`shared/navigation`: whichever header is mounted has to show and hide on
`onShowMenu` / `onHideMenu` and follow `onRouteChanged`, which list widgets emit to
navigate.
