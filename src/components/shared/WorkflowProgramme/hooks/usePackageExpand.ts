/**
 * `usePackageExpand` - which packages are expanded, and what an expanded package
 * shows.
 *
 * Expanding a package shows the **child workflow instance** that belongs to it.
 * A package carries one join to that instance: `childInstanceId`. Three cases,
 * and the node must handle all three without crashing:
 *
 *  - `childInstanceId` present -> an `instance` node: clickable, opens
 *    `core.WorkflowInstanceInspector@1.0.0` for that id.
 *  - the package is `dispatching` and no id has been adopted yet -> a `starting`
 *    note. The reconciler minted a `dispatchId` but the child instance is not
 *    attached yet; drawing a node for an instance that does not exist would
 *    offer the reader a dead link.
 *  - otherwise (`pending`, `ready`, `blocked`, ...) -> nothing to expand.
 *
 * v1 shows the single current `childInstanceId`. Where a package has been
 * dispatched more than once, `attempt` is carried on the resource so the node can
 * say how many attempts it has taken.
 */

import { useCallback, useMemo, useState } from 'react';
import { shortInstanceId } from '../format';
import type { PackageInstanceResource, Programme, ProgrammePackage } from '../types';

/** Resolve the instance node a package expands to. Never throws on a missing id. */
export const resolvePackageInstance = (pkg: ProgrammePackage): PackageInstanceResource => {
  const instanceId = pkg.childInstanceId ? String(pkg.childInstanceId) : null;

  if (instanceId) {
    return {
      packageId: pkg.id,
      kind: 'instance',
      instanceId,
      shortId: shortInstanceId(instanceId),
      status: pkg.status ?? null,
      attempt: pkg.attempt ?? null,
    };
  }

  if (String(pkg.state ?? '').toLowerCase() === 'dispatching') {
    return {
      packageId: pkg.id,
      kind: 'starting',
      status: pkg.status ?? null,
      attempt: pkg.attempt ?? null,
    };
  }

  return { packageId: pkg.id, kind: 'none', status: pkg.status ?? null, attempt: pkg.attempt ?? null };
};

/** Whether the package has anything under it to expand. */
export const isPackageExpandable = (pkg: ProgrammePackage): boolean =>
  resolvePackageInstance(pkg).kind !== 'none';

export interface UsePackageExpandResult {
  expanded: ReadonlySet<string>;
  toggle: (packageId: string) => void;
  expand: (packageId: string) => void;
  collapse: (packageId: string) => void;
  isExpanded: (packageId: string) => boolean;
  /** What one package expands to. */
  resourceFor: (pkg: ProgrammePackage) => PackageInstanceResource;
  expandableFor: (pkg: ProgrammePackage) => boolean;
  /** Ids of the packages that offer something to expand - handy for "expand all". */
  expandableIds: string[];
}

export const usePackageExpand = (programme: Programme | null): UsePackageExpandResult => {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set<string>());

  // A different programme starts collapsed: package ids are only unique within a
  // programme, so carrying the set over could open the wrong packages.
  const programmeId = programme?.programmeId ?? null;
  const [boundProgrammeId, setBoundProgrammeId] = useState<string | null>(programmeId);
  if (boundProgrammeId !== programmeId) {
    setBoundProgrammeId(programmeId);
    setExpanded(new Set<string>());
  }

  const toggle = useCallback((packageId: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(packageId)) next.delete(packageId);
      else next.add(packageId);
      return next;
    });
  }, []);

  const expand = useCallback((packageId: string) => {
    setExpanded((previous) => {
      if (previous.has(packageId)) return previous;
      const next = new Set(previous);
      next.add(packageId);
      return next;
    });
  }, []);

  const collapse = useCallback((packageId: string) => {
    setExpanded((previous) => {
      if (!previous.has(packageId)) return previous;
      const next = new Set(previous);
      next.delete(packageId);
      return next;
    });
  }, []);

  const isExpanded = useCallback((packageId: string) => expanded.has(packageId), [expanded]);

  const packages = programme?.packages ?? [];

  const expandableIds = useMemo(
    () => packages.filter((pkg) => isPackageExpandable(pkg)).map((pkg) => pkg.id),
    [packages],
  );

  return {
    expanded,
    toggle,
    expand,
    collapse,
    isExpanded,
    resourceFor: resolvePackageInstance,
    expandableFor: isPackageExpandable,
    expandableIds,
  };
};
