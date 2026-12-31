import {
  LOAD_ERROR,
  NAMESPACE,
  WALLET_ERROR,
  normalizeWorkspaceErrorCode,
  workspaceErrorMessage,
} from '../messages';
import { WP04_ERROR_CODES } from './wp04Schema';
import type { Translate } from '../../UserSecretWallet/types';

/**
 * A translator that hands back the default string, like the app does without
 * translations loaded. The key is not used - nothing is translated, which is
 * exactly the condition these tests exercise - so it is underscore-prefixed to
 * say so.
 */
const translate: Translate = (_key, defaultValue, params) => {
  const replaced = String(defaultValue).replace(/{{\s*(\w+)\s*}}/g, (match, name: string) => {
    const value = (params as Record<string, unknown> | undefined)?.[name];
    return value === undefined || value === null ? match : String(value);
  });
  return replaced;
};

describe('gitConfiguration messages', () => {
  it('uses the reactor.client.gitConfiguration namespace', () => {
    expect(NAMESPACE).toBe('reactor.client.gitConfiguration');
    expect(LOAD_ERROR.key).toBe('reactor.client.gitConfiguration.errors.load');
    expect(WALLET_ERROR.key).toBe('reactor.client.gitConfiguration.errors.wallet');
  });

  it('maps every code the WP-04 read model can answer with', () => {
    WP04_ERROR_CODES.forEach((code) => {
      const message = workspaceErrorMessage(code, translate);
      expect(message).not.toContain('Something went wrong');
      expect(message.length).toBeGreaterThan(0);
    });
  });

  it('never renders the server message: an unknown or missing code is the generic sentence', () => {
    const generic = workspaceErrorMessage(null, translate);
    expect(generic).toBe('Something went wrong reading this workspace. Try again.');
    expect(workspaceErrorMessage('SOMETHING_NEW', translate)).toBe(generic);
    expect(workspaceErrorMessage('WORKSPACE_BLEW_UP', translate)).toBe(generic);
  });

  it('normalises the code case and whitespace', () => {
    expect(normalizeWorkspaceErrorCode(' workspace_not_found ')).toBe('WORKSPACE_NOT_FOUND');
    expect(normalizeWorkspaceErrorCode(null)).toBe('');
  });

  it('reads without translations loaded', () => {
    expect(workspaceErrorMessage('WORKSPACE_NOT_FOUND', translate)).toBe(
      'That workspace could not be found.',
    );
  });
});
