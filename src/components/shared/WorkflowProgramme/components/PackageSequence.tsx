/**
 * `PackageSequence` - the packages of one programme, in programme order.
 *
 * The sequence is deliberately **a sequence, not a layout**: the server sends
 * `packages` in programme order and v1 renders them in exactly that order, top
 * to bottom, with a rail between neighbours. Automatic graph layout is the part
 * that goes wrong first, and the order the reconciler walks is the fact an
 * operator wants.
 *
 * Dependencies are shown as edges, subtle but explicit:
 *
 *  - the rail between two neighbours is marked when the lower package depends on
 *    the one directly above it (`data-adjacent-dependency="true"`);
 *  - every `dependsOn` id gets its own edge element
 *    (`data-testid="dependency-edge-<package>-<dependsOn>"`), whether or not the
 *    dependency is adjacent, so a non-adjacent edge is never lost.
 *
 * An expanded package renders its instance node directly underneath, indented -
 * the join to the read-only designer.
 */

import React from 'react';
import { entry } from '../messages';
import { resolvePackageInstance } from '../hooks/usePackageExpand';
import type { PackageSequenceProps } from '../types';
import PackageNode from './PackageNode';
import InstanceNode from './InstanceNode';

const EMPTY_LABEL = entry('sequence.empty', 'This programme has no packages.');
const EDGE_LABEL = entry('sequence.dependsOn', 'depends on');
const RAIL_LABEL = entry('sequence.rail', 'next package');

export const PackageSequence: React.FC<PackageSequenceProps> = ({
  programme,
  expanded,
  onToggle,
  onOpenInstance,
  Material,
  t,
  mode,
}) => {
  const { Box, Typography } = Material.MaterialCore;
  const packages = programme.packages ?? [];
  const label = (message: { key: string; defaultValue: string }): string =>
    t(message.key, message.defaultValue);
  const dark = mode !== 'light';

  if (packages.length === 0) {
    return (
      <Box data-testid="package-sequence" data-package-count="0" sx={{ py: 2 }}>
        <Typography variant="body2" sx={{ opacity: 0.7, fontStyle: 'italic' }}>
          {label(EMPTY_LABEL)}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      data-testid="package-sequence"
      data-package-count={packages.length}
      data-programme-id={programme.programmeId}
      sx={{ display: 'flex', flexDirection: 'column' }}
    >
      {packages.map((pkg, index) => {
        const order = index + 1;
        const previousId = index > 0 ? packages[index - 1].id : null;
        const dependsOn = Array.isArray(pkg.dependsOn) ? pkg.dependsOn : [];
        const dependsOnPrevious = previousId !== null && dependsOn.includes(previousId);
        const resource = resolvePackageInstance(pkg);
        const expandable = resource.kind !== 'none';
        const isExpanded = expanded.has(pkg.id);

        return (
          <Box key={pkg.id} data-testid={`package-row-${pkg.id}`} data-package-id={pkg.id}>
            {previousId !== null ? (
              <Box
                data-testid={`sequence-connector-${pkg.id}`}
                data-adjacent-dependency={dependsOnPrevious ? 'true' : 'false'}
                aria-label={label(RAIL_LABEL)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  pl: 2.5,
                  py: 0.25,
                  color: dark ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.4)',
                  lineHeight: 1,
                }}
              >
                <Box
                  component="span"
                  sx={{
                    width: 2,
                    height: 14,
                    bgcolor: dependsOnPrevious ? '#26a69a' : 'currentColor',
                    opacity: dependsOnPrevious ? 1 : 0.45,
                    borderRadius: 1,
                  }}
                />
                {dependsOnPrevious ? (
                  <Typography variant="caption" sx={{ opacity: 0.7 }}>
                    ↓
                  </Typography>
                ) : null}
              </Box>
            ) : null}

            <PackageNode
              pkg={pkg}
              order={order}
              dependsOnPrevious={dependsOnPrevious}
              expandable={expandable}
              expanded={isExpanded}
              onToggle={onToggle}
              Material={Material}
              t={t}
              mode={mode}
            />

            {dependsOn.map((dependencyId) => (
              <Box
                key={`${pkg.id}->${dependencyId}`}
                data-testid={`dependency-edge-${pkg.id}-${dependencyId}`}
                data-from={pkg.id}
                data-to={dependencyId}
                data-adjacent={String(dependencyId === previousId)}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  pl: 4,
                  py: 0.25,
                  color: '#26a69a',
                }}
              >
                <Typography variant="caption" sx={{ opacity: 0.9 }}>
                  ↳
                </Typography>
                <Typography variant="caption" sx={{ opacity: 0.85 }}>
                  {`${label(EDGE_LABEL)} ${dependencyId}`}
                </Typography>
              </Box>
            ))}

            {isExpanded && expandable ? (
              <Box sx={{ pt: 0.5, pb: 0.5 }}>
                <InstanceNode
                  resource={resource}
                  onOpen={onOpenInstance}
                  Material={Material}
                  t={t}
                  mode={mode}
                />
              </Box>
            ) : null}
          </Box>
        );
      })}
    </Box>
  );
};

export default PackageSequence;
