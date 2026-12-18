import CommerceHeader from './CommerceHeader';
import ContentHeader from './ContentHeader';
import DefaultHeader from './DefaultHeader';
import MinimalHeader from './MinimalHeader';
import MobileBottomHeader from './MobileBottomHeader';
import MobileDrawerHeader from './MobileDrawerHeader';
import TabsHeader from './TabsHeader';
import HeaderRegistry from './HeaderRegistry';
import HeaderResolver from './HeaderResolver';

// Register Headers
HeaderRegistry.register('default', DefaultHeader);
HeaderRegistry.register('minimal', MinimalHeader);
HeaderRegistry.register('mobile-bottom', MobileBottomHeader);
HeaderRegistry.register('mobile-drawer', MobileDrawerHeader);
HeaderRegistry.register('content', ContentHeader);
HeaderRegistry.register('commerce', CommerceHeader);
HeaderRegistry.register('tabs', TabsHeader);

export * from './types';
export { default as HeaderRegistry } from './HeaderRegistry';
export { CommerceHeader };
export { ContentHeader };
export { DefaultHeader };
export { MinimalHeader };
export { MobileBottomHeader };
export { MobileDrawerHeader };
export { TabsHeader };
export { HeaderResolver as ReactoryHeader };
export default HeaderResolver;
