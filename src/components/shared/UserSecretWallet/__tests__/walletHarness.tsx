import React from 'react';
import { createMockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';
import type { ReactorySecretKind, UserSecret } from '../types';
import { validateDocument } from './wp05Schema';

/**
 * Test harness for the user secret wallet.
 *
 * Two things this harness deliberately does, both because the first version of
 * this folder was green while the wire contract was broken:
 *
 *  1. Every document the component sends is validated against the WP-05 schema
 *     (`wp05Schema.ts`) before the fake server answers. graphql-http rejects an
 *     invalid request before the resolver runs, so a document that does not
 *     validate must fail the suite rather than return a friendly object.
 *  2. The fake server mirrors the WP-05 service
 *     (`services/ReactoryUserSecretService/secrets.ts`): save is **create
 *     only** and refuses an existing key with KEY_TAKEN (even a revoked one),
 *     an empty secret with INVALID_SECRET and an empty label with
 *     INVALID_LABEL; rotate takes key + a non-empty secret and refuses an
 *     unknown key with NOT_FOUND and a revoked one with REVOKED. It is not an
 *     upsert, because the server's is not.
 *
 * The Material stubs keep only the semantics the wallet relies on:
 *  - `Dialog` renders its children only while `open`, so a mounted-but-closed
 *    confirm cannot contribute buttons to a query.
 *  - `Button` is a real `<button>`; `TextField` a real `<input type=...>`;
 *    `Select`/`MenuItem` a real `<select>`/`<option>`.
 * Values the fake server is given are kept and never returned by any read path.
 */

const NOW = '2026-12-31T10:00:00.000Z';

type StubProps = { children?: React.ReactNode; [key: string]: any };

const PASS_THROUGH = [/^data-/, /^aria-/];

const DOM_PROPS = [
  'id',
  'className',
  'role',
  'type',
  'value',
  'name',
  'disabled',
  'placeholder',
  'autoComplete',
  'onClick',
  'onChange',
];

const domProps = (props: StubProps) => {
  const picked: StubProps = {};
  Object.keys(props).forEach((key) => {
    if (DOM_PROPS.includes(key) || PASS_THROUGH.some((pattern) => pattern.test(key))) {
      picked[key] = props[key];
    }
  });
  return picked;
};

const Box = ({ children, ...rest }: StubProps) => <div {...domProps(rest)}>{children}</div>;

const Typography = ({ children, ...rest }: StubProps) => <span {...domProps(rest)}>{children}</span>;

const Button = ({ children, onClick, disabled, ...rest }: StubProps) => (
  <button type="button" onClick={onClick} disabled={Boolean(disabled)} {...domProps(rest)}>
    {children}
  </button>
);

const CircularProgress = () => <span role="progressbar" aria-label="loading" />;

const Alert = ({ children, action }: StubProps) => (
  <div role="alert">
    {children}
    {action}
  </div>
);

const Dialog = ({ children, open }: StubProps) => (open ? <div role="dialog">{children}</div> : null);
const DialogTitle = ({ children }: StubProps) => <h2>{children}</h2>;
const DialogContent = ({ children }: StubProps) => <div>{children}</div>;
const DialogContentText = ({ children }: StubProps) => <p>{children}</p>;
const DialogActions = ({ children }: StubProps) => <div>{children}</div>;

const TextField = ({ label, value, onChange, helperText, type, disabled, placeholder }: StubProps) => (
  <div>
    <input
      aria-label={label}
      type={type ?? 'text'}
      value={value ?? ''}
      onChange={onChange ?? (() => undefined)}
      disabled={Boolean(disabled)}
      placeholder={placeholder}
    />
    {helperText ? <span data-helper={label}>{helperText}</span> : null}
  </div>
);

const FormControl = ({ children }: StubProps) => <div>{children}</div>;
const InputLabel = ({ children }: StubProps) => <span>{children}</span>;

const Select = ({ children, value, onChange, label, labelId, disabled }: StubProps) => (
  <select
    aria-label={label ?? labelId}
    value={value ?? ''}
    onChange={onChange ?? (() => undefined)}
    disabled={Boolean(disabled)}
  >
    {children}
  </select>
);

const MenuItem = ({ children, value }: StubProps) => <option value={value}>{children}</option>;

export const createWalletMaterial = () => ({
  MaterialCore: {
    Box,
    Typography,
    Button,
    CircularProgress,
    Alert,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
  },
  MaterialIcons: {},
});

const ROOT_FIELD = /\{\s*(\w+)\s*\(/;

/** Root field of a mutation document (`ReactorySaveUserSecret`, ...). */
export const mutationRootField = (document: string): string => {
  const match = ROOT_FIELD.exec(String(document ?? ''));
  return match ? match[1] : '';
};

export interface WalletHarness {
  reactory: Reactory.Client.ReactorySDK;
  il8n: { t: (key: string, options?: Record<string, unknown>) => string };
  graphqlQuery: jest.Mock;
  graphqlMutation: jest.Mock;
  /** Current server-side entries. */
  rows: () => UserSecret[];
  /** Values the component sent, kept by the fake server and never returned. */
  storedValues: () => Record<string, string>;
  /** Make the next `ReactoryUserSecrets` read fail. */
  failNextQuery: () => void;
  /** Make the next call to one mutation answer with the error arm. */
  failNextMutation: (rootField: string, code: string, message?: string) => void;
  /** Make the service answer ENCRYPTION_NOT_CONFIGURED (REACTORY_CREDENTIAL_KEY unset). */
  encryptionNotConfigured: (value?: boolean) => void;
  /** Variables passed to the mutation calls for one root field. */
  mutationVariables: (rootField: string) => Array<Record<string, any>>;
  /** Number of times a mutation was sent. */
  mutationCount: (rootField: string) => number;
}

const error = (rootField: string, code: string, message: string) => ({
  data: { [rootField]: { __typename: 'ReactoryUserSecretError', code, message } },
});

export const createWalletHarness = (seed: UserSecret[] = []): WalletHarness => {
  const rows: UserSecret[] = seed.map((row) => ({ ...row }));
  const values: Record<string, string> = {};
  const mutationErrors = new Map<string, { code: string; message: string }>();
  let queryFailure: Error | null = null;
  let noEncryptionKey = false;

  const metadata = (row: UserSecret) => ({
    __typename: 'ReactoryUserSecret',
    key: row.key,
    label: row.label,
    kind: row.kind,
    host: row.host ?? null,
    createdAt: row.createdAt ?? NOW,
    rotatedAt: row.rotatedAt ?? null,
    lastUsedAt: row.lastUsedAt ?? null,
    revoked: row.revoked,
  });

  /**
   * What graphql-http does before a resolver runs: parse the document, validate
   * it against the schema, refuse the request if it does not validate.
   */
  const assertValid = (document: string, operation: 'query' | 'mutation') => {
    const failures = validateDocument(document);
    if (failures.length > 0) {
      throw new Error(`GraphQL validation failed: ${failures.join('; ')}`);
    }
    if (operation === 'mutation' && !mutationRootField(document)) {
      throw new Error('GraphQL validation failed: the document selects no mutation field');
    }
  };

  const graphqlQuery = jest.fn(async (document: string) => {
    assertValid(document, 'query');
    if (queryFailure) {
      const failure = queryFailure;
      queryFailure = null;
      throw failure;
    }
    expect(String(document)).toContain('ReactoryUserSecrets');
    return { data: { ReactoryUserSecrets: rows.map(metadata) } };
  });

  const graphqlMutation = jest.fn(async (document: string, variables: Record<string, any> = {}) => {
    assertValid(document, 'mutation');

    const field = mutationRootField(document);
    const failure = mutationErrors.get(field);
    if (failure) {
      mutationErrors.delete(field);
      return error(field, failure.code, failure.message);
    }

    const existing = rows.find((row) => row.key === variables.key);
    const secret: unknown = variables.secret;

    if (field === 'ReactorySaveUserSecret') {
      // services/ReactoryUserSecretService/secrets.ts -> createSecret, in the
      // same order: key, kind, label, secret, the existing-key check, encrypt.
      if (typeof variables.kind !== 'string') {
        return error(field, 'INVALID_KIND', 'Choose one of the credential kinds.');
      }
      if (typeof variables.label !== 'string' || variables.label.trim().length === 0) {
        return error(field, 'INVALID_LABEL', 'Give the secret a label, so you recognise it in the list.');
      }
      if (typeof secret !== 'string' || secret.length === 0) {
        return error(field, 'INVALID_SECRET', 'Enter the value of the secret.');
      }
      if (existing) {
        return error(
          field,
          'KEY_TAKEN',
          existing.revoked
            ? `The key "${variables.key}" belongs to a revoked secret. The revoked entry is kept for the audit trail, so choose another key.`
            : `You already have a secret named "${variables.key}". Rotate it instead, or choose another key.`,
        );
      }
      if (noEncryptionKey) {
        return error(field, 'ENCRYPTION_NOT_CONFIGURED', 'Secret storage is not configured on this server.');
      }
      const created: UserSecret = {
        key: variables.key,
        label: String(variables.label).trim(),
        kind: variables.kind as ReactorySecretKind,
        host: variables.host ?? null,
        createdAt: NOW,
        rotatedAt: null,
        lastUsedAt: null,
        revoked: false,
      };
      rows.push(created);
      values[created.key] = String(secret);
      return { data: { [field]: metadata(created) } };
    }

    if (field === 'ReactoryRotateUserSecret') {
      // secrets.ts -> rotateSecret: a non-empty value, then NOT_FOUND, then
      // REVOKED, then encrypt. It touches no metadata.
      if (typeof secret !== 'string' || secret.length === 0) {
        return error(field, 'INVALID_SECRET', 'Enter the new value of the secret.');
      }
      if (!existing) {
        return error(field, 'NOT_FOUND', `You have no secret named "${variables.key}".`);
      }
      if (existing.revoked) {
        return error(
          field,
          'REVOKED',
          `The secret "${variables.key}" was revoked and can no longer be used. Add a new secret with a different key.`,
        );
      }
      if (noEncryptionKey) {
        return error(field, 'ENCRYPTION_NOT_CONFIGURED', 'Secret storage is not configured on this server.');
      }
      values[existing.key] = String(secret);
      existing.rotatedAt = NOW;
      return { data: { [field]: metadata(existing) } };
    }

    if (field === 'ReactoryRevokeUserSecret') {
      if (!existing) {
        return error(field, 'NOT_FOUND', `You have no secret named "${variables.key}".`);
      }
      existing.revoked = true;
      delete values[existing.key];
      return { data: { [field]: metadata(existing) } };
    }

    throw new Error(`unexpected mutation: ${field}`);
  });

  const sdk = createMockReactorySDK({
    // i18next fills `{{name}}` placeholders out of the options object; the
    // wallet's messages rely on that, so the harness does the same.
    translate: (key, options) => {
      const template = (options?.defaultValue as string | undefined) ?? key;
      return String(template).replace(/{{\s*(\w+)\s*}}/g, (match, name: string) => {
        const value = (options as Record<string, unknown> | undefined)?.[name];
        return value === undefined || value === null ? match : String(value);
      });
    },
  });

  const material = createWalletMaterial();
  const reactory = {
    ...sdk,
    getComponents: <T,>() => ({ Material: material }) as unknown as T,
    graphqlQuery,
    graphqlMutation,
  } as unknown as Reactory.Client.ReactorySDK;

  return {
    reactory,
    il8n: sdk.i18n,
    graphqlQuery,
    graphqlMutation,
    rows: () => rows.map((row) => ({ ...row })),
    storedValues: () => ({ ...values }),
    failNextQuery: () => {
      queryFailure = new Error('network unavailable');
    },
    failNextMutation: (rootField, code, message = 'raw server text that must not reach the user') => {
      mutationErrors.set(rootField, { code, message });
    },
    encryptionNotConfigured: (value = true) => {
      noEncryptionKey = value;
    },
    mutationVariables: (rootField) =>
      graphqlMutation.mock.calls
        .filter(([document]) => mutationRootField(document) === rootField)
        .map(([, variables]) => variables),
    mutationCount: (rootField) =>
      graphqlMutation.mock.calls.filter(([document]) => mutationRootField(document) === rootField).length,
  };
};

/** A wallet entry, metadata only. */
export const makeUserSecret = (overrides: Partial<UserSecret> = {}): UserSecret => ({
  key: 'github-pat',
  label: 'GitHub token',
  kind: 'GIT_HOST_TOKEN',
  host: 'github.com',
  createdAt: '2026-12-01T08:00:00.000Z',
  rotatedAt: null,
  lastUsedAt: '2026-12-30T12:00:00.000Z',
  revoked: false,
  ...overrides,
});

export const secret = makeUserSecret;
