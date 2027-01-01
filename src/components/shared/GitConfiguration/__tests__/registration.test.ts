import * as fs from 'fs';
import * as path from 'path';

import {
  GitConfiguration,
  GitConfigurationComponentDefinition,
  GitRemoteRow,
  GitConfigDialog,
} from '../index';

/**
 * Guards for core.GitConfiguration@1.0.0 and its shared registration.
 *
 * The registration is a data object, so it can be asserted without rendering -
 * the rendering itself is covered by GitConfiguration.test.tsx. The index files
 * are checked as text: importing them would drag the whole client component
 * graph into this unit test.
 */
describe('core.GitConfiguration@1.0.0 registration', () => {
  /** src/components - the registry file lives here. */
  const componentsDir = path.resolve(__dirname, '../../..');
  /** src/components/shared - the shared index and its catalogue. */
  const sharedDir = path.resolve(__dirname, '../..');

  it('exposes the agreed FQN and the shared component', () => {
    expect(GitConfigurationComponentDefinition.nameSpace).toBe('core');
    expect(GitConfigurationComponentDefinition.name).toBe('GitConfiguration');
    expect(GitConfigurationComponentDefinition.version).toBe('1.0.0');
    expect(GitConfigurationComponentDefinition.component).toBe(GitConfiguration);
  });

  it('is available to the roles the workspace and secret resolvers accept', () => {
    expect(GitConfigurationComponentDefinition.roles).toEqual(['USER', 'ADMIN']);
  });

  it('is wrapped with the API so a consumer only supplies the workspace path', () => {
    expect(GitConfigurationComponentDefinition.wrapWithApi).toBe(true);
  });

  it('exports the row and the dialog the chat opens', () => {
    expect(GitRemoteRow).toBeDefined();
    expect(typeof GitRemoteRow).toBe('function');
    expect(GitConfigDialog).toBeDefined();
    expect(typeof GitConfigDialog).toBe('function');
  });

  it('is listed in the client component registry so it registers at bootstrap', () => {
    const registrySource = fs.readFileSync(path.resolve(componentsDir, 'index.tsx'), 'utf8');

    expect(registrySource).toContain(
      "import { GitConfigurationComponentDefinition } from './shared/GitConfiguration';",
    );
    expect(registrySource).toMatch(/^ {2}GitConfigurationComponentDefinition,$/m);
  });

  it('is catalogued in COMPONENT_INDEX.yaml', () => {
    const indexSource = fs.readFileSync(path.resolve(sharedDir, 'COMPONENT_INDEX.yaml'), 'utf8');

    expect(indexSource).toContain('name: "GitConfiguration"');
    expect(indexSource).toContain('path: "./GitConfiguration/"');
    expect(indexSource).toContain('registration: "core.GitConfiguration@1.0.0"');
    expect(indexSource).toContain(
      'exports: ["GitConfiguration", "GitRemoteRow", "GitConfigDialog"]',
    );
  });

  it('is exported from components/shared/index.tsx', () => {
    const sharedIndex = fs.readFileSync(path.resolve(sharedDir, 'index.tsx'), 'utf8');

    expect(sharedIndex).toContain("from './GitConfiguration'");
    expect(sharedIndex).toMatch(/export const GitConfiguration\b/);
    expect(sharedIndex).toMatch(/GitRemoteRow,\s*\n?\s*GitConfigDialog/);
  });
});
