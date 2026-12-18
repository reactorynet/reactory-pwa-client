import React from 'react';
import { useTheme } from '@mui/material/styles';
import { useReactory } from '@reactory/client-core/api/ApiProvider';
import { MappedSlotConfig, SlotViewportConfig } from './types';
import { useMatchingQuery } from './hooks/useMatchingQuery';
import { applyViewport, viewportMediaQuery } from './viewport';

export interface RouteSlotProps {
  config?: MappedSlotConfig;
  fallback?: React.ReactNode;
}

const NO_VIEWPORTS: SlotViewportConfig[] = [];

const RouteSlot: React.FC<RouteSlotProps> = ({ config, fallback }) => {
  const reactory = useReactory();
  const { breakpoints } = useTheme();

  const viewports = config?.viewports || NO_VIEWPORTS;
  const queries = React.useMemo(
    () => viewports.map((entry) => viewportMediaQuery(entry, breakpoints)),
    [viewports, breakpoints],
  );
  const activeViewport = useMatchingQuery(queries);

  if (!config) {
    return fallback ? <>{fallback}</> : null;
  }

  const slot = applyViewport(config, viewports[activeViewport]);

  if (slot.show === false) {
    return null;
  }

  const { componentFqn, propsMap } = slot;
  const props = slot.props || {};
  if (!componentFqn) {
    return fallback ? <>{fallback}</> : null;
  }

  const Component = reactory.getComponent<React.ComponentType<any>>(componentFqn);
  if (!Component) {
    return fallback ? <>{fallback}</> : null;
  }

  let mappedProps: Record<string, unknown> = { ...props };
  if (propsMap && reactory.utils?.objectMapper) {
    try {
      const mapped = reactory.utils.objectMapper(
        { reactory, props, route: slot },
        propsMap,
      );
      if (mapped && typeof mapped === 'object') {
        mappedProps = { ...mappedProps, ...(mapped as Record<string, unknown>) };
      }
    } catch (error) {
      reactory.warning('Failed to map slot props', error);
    }
  }

  return <Component {...mappedProps} />;
};

export default RouteSlot;
