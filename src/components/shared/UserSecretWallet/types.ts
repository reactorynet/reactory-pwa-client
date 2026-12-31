/**
 * Shared types for the user secret wallet (WP-06).
 *
 * The wallet reads and writes the caller's own credentials through the
 * `ReactoryUserSecrets` / `ReactorySaveUserSecret` / `ReactoryRotateUserSecret` /
 * `ReactoryRevokeUserSecret` resolvers. Every read path is metadata only: a
 * secret value is written once and never travels back to the browser, so
 * `UserSecret` deliberately has no `value`, `secret` or `secretPreview` field.
 */

export type ReactorySecretKind =
  | 'PAT'
  | 'GIT_HOST_TOKEN'
  | 'API_KEY'
  | 'WEBHOOK_CUSTOM'
  | 'OTHER';

/** The values of the `ReactorySecretKind` enum, in the order the picker shows them. */
export const SECRET_KINDS: ReadonlyArray<ReactorySecretKind> = [
  'PAT',
  'GIT_HOST_TOKEN',
  'API_KEY',
  'WEBHOOK_CUSTOM',
  'OTHER',
];

/**
 * One wallet entry, exactly as `ReactoryUserSecrets` returns it.
 *
 * Metadata only - there is no value, no preview and no ciphertext here.
 */
export interface UserSecret {
  key: string;
  label: string;
  kind: ReactorySecretKind;
  /** Host the credential belongs to (a PAT or git host token). */
  host?: string | null;
  createdAt?: string | null;
  rotatedAt?: string | null;
  /** Last time a server-side consumer resolved this secret for use. */
  lastUsedAt?: string | null;
  revoked: boolean;
}

/** The error arm of the `ReactoryUserSecretResult` union (`ReactoryUserSecretError`). */
export interface UserSecretErrorPayload {
  code?: string | null;
  message?: string | null;
}

/**
 * Either arm of `ReactoryUserSecretResult`, as it arrives on the wire. The
 * client narrows it on `__typename` and falls back to the presence of `code`.
 */
export type UserSecretResultPayload =
  | ((Partial<UserSecret> & UserSecretErrorPayload & { __typename?: string | null }) | null | undefined);

/** `create` adds a new entry; `rotate` replaces the value of an existing one. */
export type SecretEditorMode = 'create' | 'rotate';

/** `il8n.t` with the `defaultValue` convention used across the client. */
export type Translate = (
  key: string,
  defaultValue: string,
  params?: Record<string, unknown>,
) => string;

export interface UserSecretWalletProps {
  reactory: Reactory.Client.ReactorySDK;
  /** Translator; `il8n.t(key, { defaultValue })`. Falls back to the default strings. */
  il8n?: any;
  /** Heading of the list. Defaults to "My secrets". */
  title?: string;
  /** Kind preselected by the add dialog. */
  defaultKind?: ReactorySecretKind;
  /** Notified after a secret was added, rotated or revoked. */
  onChanged?: () => void;
}

export interface SecretEditorDialogProps {
  open: boolean;
  mode: SecretEditorMode;
  /** The entry being edited. Required in `rotate` mode. */
  secret?: UserSecret | null;
  reactory: Reactory.Client.ReactorySDK;
  il8n?: any;
  /** Material module, when the caller already resolved one. */
  Material?: Reactory.Client.Web.IMaterialModule;
  defaultKind?: ReactorySecretKind;
  /**
   * Host prefilled for a host-scoped entry: the git configuration screen opens
   * the editor for a remote's host, so the user does not retype it. Ignored in
   * `rotate` mode, where the host is the entry's own.
   */
  defaultHost?: string;
  onClose: () => void;
  /** Called after a successful save so the list can refetch. */
  onSaved?: (key: string) => void;
}

export interface SecretRowProps {
  secret: UserSecret;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  onRotate: (secret: UserSecret) => void;
  onRevoke: (secret: UserSecret) => Promise<void>;
}
