import {
  createTranslator,
  formatSecretDate,
  normalizeSecretErrorCode,
  secretErrorMessage,
  secretKindLabel,
} from '../messages';
import { WP05_ERROR_CODES } from './wp05Schema';

const t = createTranslator(); // no il8n: the defaultValue is used verbatim

/**
 * The error-code map, driven by the codes WP-05's ReactoryUserSecretErrorCode
 * union actually defines (plus the resolver's UNKNOWN fallback). Every one of
 * them must land on a specific sentence - none of them may fall through to the
 * generic message, which is what the user saw for a duplicate key before.
 */
describe('secretErrorMessage', () => {
  const GENERIC = 'Something went wrong with your secrets. Try again.';

  it.each(WP05_ERROR_CODES.filter((code) => code !== 'UNKNOWN'))(
    'maps %s to its own sentence',
    (code) => {
      const message = secretErrorMessage(code, t);
      expect(message).toBeTruthy();
      expect(message).not.toBe(GENERIC);
    },
  );

  it('maps UNKNOWN to the generic sentence', () => {
    expect(secretErrorMessage('UNKNOWN', t)).toBe(GENERIC);
  });

  it('maps the codes WP-05 emits for a refused write', () => {
    expect(secretErrorMessage('KEY_TAKEN', t)).toBe(
      'You already have a secret with this key. Choose another key, or rotate the existing one.',
    );
    expect(secretErrorMessage('INVALID_LABEL', t)).toBe(
      'Give the secret a label so you can recognise it.',
    );
    expect(secretErrorMessage('INVALID_KIND', t)).toBe('Choose one of the credential kinds.');
    expect(secretErrorMessage('INVALID_SECRET', t)).toBe('Enter the value of the secret.');
    expect(secretErrorMessage('ENCRYPTION_NOT_CONFIGURED', t)).toBe(
      'This server cannot store secrets yet. Ask an administrator to configure secret storage.',
    );
  });

  it('keeps the historical aliases pointing at the same sentences', () => {
    // Codes the server does not send today; kept as a fallback net.
    expect(secretErrorMessage('KEY_EXISTS', t)).toBe(secretErrorMessage('KEY_TAKEN', t));
    expect(secretErrorMessage('ALREADY_EXISTS', t)).toBe(secretErrorMessage('KEY_TAKEN', t));
    expect(secretErrorMessage('KEY_NOT_FOUND', t)).toBe(secretErrorMessage('NOT_FOUND', t));
    expect(secretErrorMessage('SECRET_REVOKED', t)).toBe(secretErrorMessage('REVOKED', t));
  });

  it('normalises case and whitespace before lookup', () => {
    expect(normalizeSecretErrorCode('  key_taken ')).toBe('KEY_TAKEN');
    expect(secretErrorMessage(' key_taken ', t)).toBe(secretErrorMessage('KEY_TAKEN', t));
  });

  it('falls back to the generic sentence for a code it does not know', () => {
    expect(secretErrorMessage('SOMETHING_NEW', t)).toBe(GENERIC);
    expect(secretErrorMessage(null, t)).toBe(GENERIC);
    expect(secretErrorMessage(undefined, t)).toBe(GENERIC);
  });
});

describe('secretKindLabel', () => {
  it('labels every kind', () => {
    expect(secretKindLabel('PAT', t)).toBe('Personal access token');
    expect(secretKindLabel('GIT_HOST_TOKEN', t)).toBe('Git host token');
    expect(secretKindLabel('API_KEY', t)).toBe('API key');
    expect(secretKindLabel('WEBHOOK_CUSTOM', t)).toBe('Webhook secret');
    expect(secretKindLabel('OTHER', t)).toBe('Other');
  });

  it('falls back to the raw value for a kind it does not know', () => {
    expect(secretKindLabel('SSH_KEY' as any, t)).toBe('SSH_KEY');
  });
});

describe('formatSecretDate', () => {
  it('reads the day out of an ISO timestamp', () => {
    expect(formatSecretDate('2026-12-30T12:00:00.000Z')).toBe('2026-12-30');
  });

  it('handles a real Date string the server might send instead', () => {
    // Not ISO-8601: the fallback parses it as a date and reports the day.
    const parsed = formatSecretDate('Tue Dec 30 2026 12:00:00 GMT+0000 (Coordinated Universal Time)');
    expect(parsed).toMatch(/^2026-12-(29|30)$/);
  });

  it('returns null for a missing or unreadable value', () => {
    expect(formatSecretDate(null)).toBeNull();
    expect(formatSecretDate(undefined)).toBeNull();
    expect(formatSecretDate('')).toBeNull();
    expect(formatSecretDate('not a date')).toBeNull();
  });
});

describe('createTranslator', () => {
  it('uses defaultValue when no il8n is supplied', () => {
    expect(t('any.key', 'Default text')).toBe('Default text');
  });

  it('uses il8n.t when it answers, and survives one that throws', () => {
    const il8n = { t: jest.fn((key: string, options: any) => `${options.defaultValue}!`) };
    expect(createTranslator(il8n)('k', 'Hello')).toBe('Hello!');

    const broken = {
      t: () => {
        throw new Error('i18n down');
      },
    };
    expect(createTranslator(broken)('k', 'Hello')).toBe('Hello');
  });

  it('falls back to defaultValue when il8n.t returns nothing', () => {
    expect(createTranslator({ t: () => '' })('k', 'Hello')).toBe('Hello');
  });
});
