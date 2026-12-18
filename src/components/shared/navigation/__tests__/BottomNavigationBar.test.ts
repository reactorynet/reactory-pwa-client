import { splitBottomNavigation } from '../BottomNavigationBar';
import { NavigationItem } from '../types';

const item = (path: string, items: NavigationItem[] = []): NavigationItem => ({
  id: path, title: path, icon: null, image: null, sx: [], link: { kind: 'internal', to: path }, path, isActive: false, items,
});
const paths = (items: NavigationItem[]) => items.map(({ path }) => path);

describe('splitBottomNavigation', () => {
  it('shows no More when the bar already covers the menu', () => {
    const items = [item('/a'), item('/b')];
    expect(splitBottomNavigation(items, [], 5)).toEqual({ tabs: items, sheet: [] });
    expect(splitBottomNavigation(items, [item('/b')], 5).sheet).toEqual([]);
  });

  it('gives up the last tab for More when there is more to reach', () => {
    const items = ['/a', '/b', '/c', '/d', '/e'].map((path) => item(path));
    const { tabs, sheet } = splitBottomNavigation(items, [item('/settings')], 5);
    expect(paths(tabs)).toEqual(['/a', '/b', '/c', '/d']);
    expect(sheet.map(paths)).toEqual([['/e'], ['/settings']]);
  });

  it('does not list an overflowing entry twice', () => {
    const menu = ['/a', '/b', '/c', '/d'].map((path) => item(path));
    const { tabs, sheet } = splitBottomNavigation(menu, menu, 3);
    expect(paths(tabs)).toEqual(['/a', '/b']);
    expect(sheet.map(paths)).toEqual([['/a', '/b', '/c', '/d']]);
  });

  it('offers More for entries nested below a tab', () => {
    const items = [item('/a', [item('/a/1')])];
    expect(splitBottomNavigation(items, items, 5).sheet).toHaveLength(1);
  });
});
