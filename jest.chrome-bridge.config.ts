/**
 * Jest config for the Chrome Browser Bridge pairing UI
 * (`core.ChromeBridgePage@1.0.0` / `core.ChromeBridgeSessionPage@1.0.0`).
 *
 * Same reason as `jest.password-reset.config.ts`: the base config excludes the
 * whole `src/components/plugins/reactory-core` submodule from jest, so this
 * narrow config re-includes just this module's suites and keeps the two
 * generated-import files excluded.
 *
 * Run with:  npm run test:chrome-bridge
 */
import base from './jest.config';

export default async () => {
  const config: any = await (base as any)();

  config.displayName = 'reactory-pwa-client:chrome-bridge';

  config.testPathIgnorePatterns = [
    '/node_modules/',
    '/build/',
    '/dist/',
    '<rootDir>/src/api/objectMapper/objectMapper.test.ts',
    '<rootDir>/src/components/plugins/reactory-core/__tests__/componentRegistration.test.ts',
    '<rootDir>/src/components/plugins/reactory-core/organization-management/__tests__/OrganizationListPanel.test.tsx',
  ];

  config.testMatch = [
    '<rootDir>/src/components/plugins/reactory-core/chrome-bridge/**/*.{spec,test}.{js,jsx,ts,tsx}',
  ];

  // This module owns its coverage target; a global 50% gate would be measured
  // against the whole app graph.
  delete config.coverageThreshold;

  return config;
};
