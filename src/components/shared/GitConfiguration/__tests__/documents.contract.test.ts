import {
  WORKSPACE_QUERY,
  WORKSPACE_ROOT_FIELD,
  readWorkspaceResult,
} from '../documents';
import {
  USER_SECRETS_QUERY,
  REVOKE_USER_SECRET_MUTATION,
} from '../../UserSecretWallet/documents';
import { validateDocument } from '../../UserSecretWallet/__tests__/wp05Schema';
import { validateWorkspaceDocument } from './wp04Schema';

/**
 * The wire contract of the git configuration screen.
 *
 * The screen reads the WP-04 workspace read model and writes through WP-06's
 * wallet mutations, so both contracts are pinned here: a document that
 * graphql-http would reject must fail this suite rather than at runtime.
 */
describe('GitConfiguration documents', () => {
  it('validates the workspace query against the WP-04 schema', () => {
    expect(validateWorkspaceDocument(WORKSPACE_QUERY)).toEqual([]);
  });

  it('selects webUrl and never the raw remote url', () => {
    expect(WORKSPACE_QUERY).toContain('webUrl');
    expect(WORKSPACE_QUERY).not.toMatch(/\burl\b/);
  });

  it('selects no credential field, and the wallet documents stay WP-05 valid', () => {
    // A workspace read has nothing to do with the wallet's values.
    expect(WORKSPACE_QUERY).not.toMatch(/\bsecret\b/i);
    expect(WORKSPACE_QUERY).not.toContain('credential');

    // The two wallet documents the screen sends reuse WP-06's contract verbatim.
    expect(validateDocument(USER_SECRETS_QUERY)).toEqual([]);
    expect(validateDocument(REVOKE_USER_SECRET_MUTATION)).toEqual([]);
  });

  it('narrows the workspace union on both arms', () => {
    const workspace = readWorkspaceResult({
      data: {
        ReactoryWorkspace: {
          __typename: 'ReactoryWorkspace',
          id: '/tmp/demo.code-workspace',
          name: 'demo',
          path: '/tmp/demo.code-workspace',
          folders: [],
          git: null,
        },
      },
    });
    expect(workspace.code).toBeUndefined();
    expect(workspace.workspace?.path).toBe('/tmp/demo.code-workspace');

    const refused = readWorkspaceResult({
      data: {
        ReactoryWorkspace: {
          __typename: 'ReactoryWorkspaceError',
          code: 'WORKSPACE_NOT_FOUND',
          message: 'raw server text',
        },
      },
    });
    expect(refused.workspace).toBeUndefined();
    expect(refused.code).toBe('WORKSPACE_NOT_FOUND');

    // An unreadable payload is UNKNOWN, which maps to the generic sentence.
    expect(readWorkspaceResult({ data: {} }).code).toBe('UNKNOWN');
    expect(readWorkspaceResult(null).code).toBe('UNKNOWN');
  });

  it('names the union root field it narrows', () => {
    expect(WORKSPACE_ROOT_FIELD).toBe('ReactoryWorkspace');
  });
});
