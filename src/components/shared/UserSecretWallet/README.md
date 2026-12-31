# UserSecretWallet (`core.UserSecretWallet@1.0.0`)

The signed-in user's own credential wallet: **list**, **add**, **rotate**, **revoke**.
Shared component (WP-06), mounts standalone, from an app route, inside the chat side panel,
and is the credential picker the git configuration screen (WP-08) builds on.

```
UserSecretWallet.tsx      list + add/rotate/revoke wiring, loading/empty/error states
SecretEditorDialog.tsx    create (label/key/kind/host/secret) and rotate (secret only)
SecretRow.tsx             one entry: label, kind, host, last used, revoked; revoke confirm
types.ts                  UserSecret (metadata only), ReactorySecretKind, prop types
documents.ts              the four GraphQL documents + union narrowing
messages.ts               i18n keys (reactor.client.userSecretWallet.*) + error-code map
index.ts                  public surface (also exports SecretEditorDialog for WP-08)
```

## The contract it is written against (WP-05)

Read from the WP-05 branch `feature/REACTORY-302016408-20261231-3066467597`:
`src/modules/reactory-core/graph/types/System/UserSecret.graphql`,
`src/modules/reactory-core/types/UserSecret.ts` (`ReactoryUserSecretErrorCode`) and
`src/modules/reactory-core/services/ReactoryUserSecretService/secrets.ts`.

```graphql
Query    ReactoryUserSecrets: [ReactoryUserSecret!]!
Mutation ReactorySaveUserSecret(key: String!, label: String!, kind: ReactorySecretKind!,
                                secret: String!, host: String): ReactoryUserSecretResult
Mutation ReactoryRotateUserSecret(key: String!, secret: String!): ReactoryUserSecretResult
Mutation ReactoryRevokeUserSecret(key: String!): ReactoryUserSecretResult
union    ReactoryUserSecretResult = ReactoryUserSecret | ReactoryUserSecretError
type     ReactoryUserSecretError { code: String!  message: String! }
```

Three properties of that contract decide the behaviour, and each one is enforced by a test:

- **`secret` is non-null on save and on rotate.** A blank field is not a request the server can
  accept, so there is no "leave blank to keep the stored value". The rotate dialog requires a
  value (`secret: String!`), which is why the field is required in both modes.
- **save is create-only.** An existing key - even a revoked one - answers `KEY_TAKEN`; it is not
  a way to edit a label, kind or host. There is **no metadata update** anywhere in WP-05, so the
  rotate dialog shows the entry's label/kind/host read-only and changes only the value. Editing
  metadata today means adding a new secret and revoking the old one.
- **rotate is `key` + `secret` only**, and refuses an empty value (`INVALID_SECRET`), an unknown
  key (`NOT_FOUND`) and a revoked entry (`REVOKED`).

The error codes the server can return are `FORBIDDEN, KEY_TAKEN, NOT_FOUND, REVOKED, INVALID_KEY,
INVALID_LABEL, INVALID_KIND, INVALID_SECRET, ENCRYPTION_NOT_CONFIGURED` plus the resolver's
`UNKNOWN` fallback. `messages.ts` maps every one of them; `documents.contract.test.ts` pins the
list and `messages.test.ts` asserts none of them falls through to the generic sentence.

## The rules it enforces

- **No value is ever displayed, previewed or revealed.** `ReactoryUserSecrets` returns metadata
  only and `UserSecret` has no field a value could arrive in. Rotating is the only way to change
  a value; the field is always empty when the dialog opens.
- **One mutation per save.** Create sends `ReactorySaveUserSecret`, rotate sends
  `ReactoryRotateUserSecret`. Nothing is sent before the value, so a refused first call can never
  swallow the token the user typed.
- **Revoke is a confirm.** The row stays listed afterwards, greyed (`data-revoked="true"`), with
  its actions removed.
- **Errors are code-mapped.** `ReactoryUserSecretError.code` becomes a translated sentence via
  `messages.ts`; the server's own `message` is never rendered, and an unknown code falls back to
  a neutral sentence.
- **Documents validate.** `walletHarness.tsx` validates every document against the transcribed
  WP-05 schema before the fake server answers, so a document the server would reject fails the
  suite rather than the user's session.
- **Localisation**: every string is `il8n.t('reactor.client.userSecretWallet.*', { defaultValue })`.

## Using it

```tsx
// Standalone / app route
<UserSecretWallet reactory={reactory} il8n={il8n} />

// Create a credential from another screen (WP-08) - the dialog needs no wallet
<SecretEditorDialog
  open={open}
  mode="create"
  reactory={reactory}
  il8n={il8n}
  defaultKind="PAT"
  onClose={() => setOpen(false)}
  onSaved={() => refetch()}
/>
```

`Material` comes from `reactory.getComponents(['material-ui.Material'])`, so no MUI import is
made here; `SecretEditorDialog` also accepts a `Material` prop when the caller already resolved
one.

## Tests

`npx jest src/components/shared/UserSecretWallet` (`yarn test` runs the whole suite).

- `documents.contract.test.ts` - every document validates against the transcribed WP-05 schema
  (`__tests__/wp05Schema.ts`), `$secret` is non-null where the server declares it, no read path
  selects a value, and the union-narrowing helper's defensive arms.
- `UserSecretWallet.test.tsx` - criterion 1-5 behaviour plus a standalone-`SecretEditorDialog`
  case for WP-08.
- `messages.test.ts` - the error-code map, kind labels, date formatting.
- `registration.test.ts` - the FQN, roles, `wrapWithApi`, the three index files.
