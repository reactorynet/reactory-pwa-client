import {
  isPackageExpandable,
  resolvePackageInstance,
} from '../hooks/usePackageExpand';
import { formatClock, formatTimestamp, packageHeading, shortInstanceId, shortSha } from '../format';
import { makePackage } from './programmeHarness';

/**
 * The join between a package and the designer's instance view, and the small
 * formatters the nodes use. Both are pure, so they are tested without rendering.
 */

describe('resolvePackageInstance', () => {
  it('resolves a package with a childInstanceId to an instance node', () => {
    const resource = resolvePackageInstance(
      makePackage({
        id: 'wp-01',
        state: 'succeeded',
        attempt: 1,
        childInstanceId: '6b363581792819b8fac06aa7',
        status: 'merged',
      }),
    );

    expect(resource.kind).toBe('instance');
    expect(resource.instanceId).toBe('6b363581792819b8fac06aa7');
    // The label is the shortened id, the join to the designer is the full one.
    expect(resource.shortId).toBe('6b363581…6aa7');
    expect(resource.status).toBe('merged');
    expect(resource.attempt).toBe(1);
  });

  it('resolves a dispatching package with no instance to "starting"', () => {
    const resource = resolvePackageInstance(
      makePackage({ id: 'wp-02', state: 'dispatching', attempt: 1, dispatchId: 'dispatch-1' }),
    );

    expect(resource.kind).toBe('starting');
    expect(resource.instanceId).toBeUndefined();
    expect(resource.attempt).toBe(1);
  });

  it('resolves a pending or ready package to nothing', () => {
    ['pending', 'ready', 'blocked', 'cancelled', 'failed', ''].forEach((state) => {
      const resource = resolvePackageInstance(makePackage({ id: 'wp-03', state }));
      expect(resource.kind).toBe('none');
      expect(isPackageExpandable(makePackage({ id: 'wp-03', state }))).toBe(false);
    });
  });

  it('does not crash on a package whose fields are all null', () => {
    const resource = resolvePackageInstance({
      id: 'wp-04',
      state: 'running',
      childInstanceId: null,
      dependsOn: null,
      attempt: null,
      status: null,
    });

    // `running` with no adopted instance is still nothing to open: the node says
    // nothing rather than offering a dead link.
    expect(resource.kind).toBe('none');
    expect(resource.instanceId).toBeUndefined();
  });

  it('offers an expand control for exactly the two cases that have something under them', () => {
    expect(isPackageExpandable(makePackage({ id: 'a', state: 'running', childInstanceId: 'i-1' }))).toBe(true);
    expect(isPackageExpandable(makePackage({ id: 'b', state: 'dispatching' }))).toBe(true);
    expect(isPackageExpandable(makePackage({ id: 'c', state: 'pending' }))).toBe(false);
  });
});

describe('the formatters', () => {
  it('renders a timestamp as an unambiguous UTC clock reading', () => {
    expect(formatTimestamp('2027-01-01T10:29:53.251Z')).toBe('2027-01-01 10:29');
    expect(formatTimestamp(null)).toBe('');
    expect(formatTimestamp(undefined)).toBe('');
  });

  it('shortens an instance id at the ends, never in the middle of a short one', () => {
    expect(shortInstanceId('6b363581792819b8fac06aa7')).toBe('6b363581…6aa7');
    expect(shortInstanceId('short-id')).toBe('short-id');
    expect(shortInstanceId(null)).toBe('');
  });

  it('shortens a merge SHA the way git does', () => {
    expect(shortSha('7f0ad2e5b8d886ba779bfb25f3e30ec6b5030b65')).toBe('7f0ad2e');
    expect(shortSha('abc')).toBe('abc');
    expect(shortSha(null)).toBe('');
  });

  it('puts the package id and title on the node', () => {
    expect(packageHeading('wp-02', 'Workspace-scoped file access')).toBe(
      'wp-02 · Workspace-scoped file access',
    );
    expect(packageHeading('wp-02', null)).toBe('wp-02');
    expect(packageHeading('wp-02', '   ')).toBe('wp-02');
  });

  it('formats the "as of" clock time', () => {
    const at = new Date(2027, 0, 1, 9, 5, 7).getTime();
    expect(formatClock(at)).toBe('09:05:07');
    expect(formatClock(null)).toBe('');
  });
});
