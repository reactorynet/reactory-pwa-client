import * as fs from 'fs';
import * as path from 'path';

import { UserSecretWallet, UserSecretWalletComponentDefinition, SecretEditorDialog } from '../index';
import { SECRET_KINDS } from '../types';

/**
 * Guards for core.UserSecretWallet@1.0.0.
 *
 * The registration is a data object, so it can be asserted without rendering -
 * the rendering itself is covered by UserSecretWallet.test.tsx. The index files
 * are checked as text: importing them would drag the whole client component
 * graph into this unit test.
 */
describe('core.UserSecretWallet@1.0.0 registration', () => {
  /** src/components - the registry file lives here. */
  const componentsDir = path.resolve(__dirname, '../../..');
  /** src/components/shared - the shared index and its catalogue. */
  const sharedDir = path.resolve(__dirname, '../..');

  it('exposes the agreed FQN and the shared component', () => {
    expect(UserSecretWalletComponentDefinition.nameSpace).toBe('core');
    expect(UserSecretWalletComponentDefinition.name).toBe('UserSecretWallet');
    expect(UserSecretWalletComponentDefinition.version).toBe('1.0.0');
    expect(UserSecretWalletComponentDefinition.component).toBe(UserSecretWallet);
  });

  it('is available to the roles the secret resolvers accept', () => {
    // Every call is scoped to context.user._id and requires USER or ADMIN; the
    // wallet is the user's own, so those are the roles that can use it.
    expect(UserSecretWalletComponentDefinition.roles).toEqual(['USER', 'ADMIN']);
  });

  it('is wrapped with the API so a consumer does not have to thread reactory through', () => {
    expect(UserSecretWalletComponentDefinition.wrapWithApi).toBe(true);
  });

  it('exports SecretEditorDialog for the git configuration screen (WP-08)', () => {
    expect(SecretEditorDialog).toBeDefined();
    expect(typeof SecretEditorDialog).toBe('function');
  });

  it('is listed in the client component registry so it registers at bootstrap', () => {
    const registrySource = fs.readFileSync(path.resolve(componentsDir, 'index.tsx'), 'utf8');

    expect(registrySource).toContain(
      "import { UserSecretWalletComponentDefinition } from './shared/UserSecretWallet';",
    );
    expect(registrySource).toMatch(/^ {2}UserSecretWalletComponentDefinition,$/m);
  });

  it('is catalogued in COMPONENT_INDEX.yaml', () => {
    const indexSource = fs.readFileSync(
      path.resolve(sharedDir, 'COMPONENT_INDEX.yaml'),
      'utf8',
    );

    expect(indexSource).toContain('name: "UserSecretWallet"');
    expect(indexSource).toContain('path: "./UserSecretWallet/"');
    expect(indexSource).toContain('registration: "core.UserSecretWallet@1.0.0"');
  });

  it('is exported from components/shared/index.tsx', () => {
    const sharedIndex = fs.readFileSync(path.resolve(sharedDir, 'index.tsx'), 'utf8');

    expect(sharedIndex).toContain("from './UserSecretWallet'");
    expect(sharedIndex).toMatch(/export const UserSecretWallet\b/);
  });

  it('lists every ReactorySecretKind the server enum defines', () => {
    expect([...SECRET_KINDS]).toEqual(['PAT', 'GIT_HOST_TOKEN', 'API_KEY', 'WEBHOOK_CUSTOM', 'OTHER']);
  });
});
