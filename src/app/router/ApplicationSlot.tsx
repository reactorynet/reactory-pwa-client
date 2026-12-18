import React from 'react';
import { useReactory } from '@reactory/client-core/api/ApiProvider';
import { ReactoryApiEventNames } from '@reactory/client-core/api/ApiEventNames';
import RouteSlot from './RouteSlot';
import { MappedSlotConfig, SlotViewportConfig } from './types';

export type ApplicationSlotName = 'header' | 'footer';

interface NavigationComponent {
  componentFqn?: string | null;
  componentProps?: Record<string, unknown> | null;
  componentPropertyMap?: Record<string, unknown> | null;
  contextType?: string | null;
  viewports?: SlotViewportConfig[] | null;
}

export interface ApplicationSlotProps {
  slot: ApplicationSlotName;
  fallback?: React.ReactNode;
}

export const slotFromNavigationComponents = (
  navigationComponents: NavigationComponent[] | null | undefined,
  slot: ApplicationSlotName,
): MappedSlotConfig | undefined => {
  const definition = (navigationComponents || []).find((item) => item?.contextType === slot);
  if (!definition) return undefined;
  return {
    componentFqn: definition.componentFqn || undefined,
    props: definition.componentProps || undefined,
    propsMap: definition.componentPropertyMap || undefined,
    viewports: definition.viewports || undefined,
  };
};

/**
 * The header or footer an application uses on every route that does not define
 * its own. Read from the `navigation_components` client setting.
 */
const ApplicationSlot: React.FC<ApplicationSlotProps> = ({ slot, fallback }) => {
  const reactory = useReactory();
  const [, refresh] = React.useReducer((count: number) => count + 1, 0);

  // The route tree is memoised, so a new status reaches it only through this event.
  React.useEffect(() => {
    reactory.on(ReactoryApiEventNames.onApiStatusUpdate, refresh);
    return () => {
      reactory.off(ReactoryApiEventNames.onApiStatusUpdate, refresh);
    };
  }, [reactory]);

  const status = reactory.$user as unknown as { navigationComponents?: NavigationComponent[] } | null;
  const config = slotFromNavigationComponents(status?.navigationComponents, slot);

  return <RouteSlot config={config} fallback={fallback} />;
};

export default ApplicationSlot;
