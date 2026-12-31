# Test plan - UserSecretWallet (WP-06)

Four suites. The fake server in `walletHarness.tsx` mirrors WP-05's service and validates every
document against the schema transcribed in `wp05Schema.ts` before it answers.

## `documents.contract.test.ts` (12 tests)

R1. All four documents validate against the WP-05 schema (`graphql` `validate()`), which is what
graphql-http does before a resolver runs. `$secret` is non-null on save and rotate where WP-05
declares `secret: String!`; no read path selects a value, preview or ciphertext; the error-code
vocabulary is pinned; and the union-narrowing helper's defensive arms (null payload, error arm
without `code`, success arm without `key`, `__typename`-less payload) are covered.

## `UserSecretWallet.test.tsx` (29 tests)

| Acceptance criterion | Test |
|---|---|
| 1. list from `ReactoryUserSecrets`; no value or ciphertext anywhere | `the list > renders the user secrets ... metadata only`, `never asks the server for a secret value and renders none`, `orders active secrets before revoked ones and greys the revoked rows` |
| 2. add via `ReactorySaveUserSecret`, masked input, refetch, new row | `add > creates through ReactorySaveUserSecret, refetches and shows the new row`; `requires a value before it creates anything`; `shows the mapped KEY_TAKEN sentence when the key is already in use`; `offers every ReactorySecretKind in the kind picker` |
| 3. rotate opens blank + masked, submits `ReactoryRotateUserSecret`, nothing shown | `rotate > opens with a blank masked field and submits ReactoryRotateUserSecret` (asserts exactly one mutation and no save call); `refuses a blank value - WP-05 declares secret: String!`; `shows the entry read-only: WP-05 has no metadata update`; `maps REVOKED when the entry was revoked in another tab` |
| 4. revoke confirms then `ReactoryRevokeUserSecret`; row stays greyed | `revoke > confirms first, then ...`; `leaves the row alone when the confirm is cancelled` |
| 5. loading / empty / error states; server code mapped, never raw | `states and errors >` - loading, empty, load failure + retry, mapped FORBIDDEN, unknown code -> generic, KEY_TAKEN in the editor, ENCRYPTION_NOT_CONFIGURED |
| WP-08 reuse | `SecretEditorDialog used on its own >` resolves Material through `reactory` with no `Material` prop, and saves a PAT reporting the key |

## `messages.test.ts` (20 tests)

The error-code map driven off `WP05_ERROR_CODES`: every code WP-05 can emit maps to its own
sentence (none falls through to the generic one), the historical aliases still point at the same
sentences, case/whitespace is normalised, unknown codes fall back; kind labels; `formatSecretDate`
(ISO, a real Date string, missing and unreadable values); the translator helper's fallbacks.

## `registration.test.ts` (8 tests)

Criterion 6: FQN `core.UserSecretWallet@1.0.0`, roles `USER`/`ADMIN`, `wrapWithApi`, exported from
`components/shared/index.tsx`, catalogued in `COMPONENT_INDEX.yaml`, registered in
`src/components/index.tsx`, and `SecretEditorDialog` exported for WP-08.

## Mutation check performed

Reverting `$secret: String!` to `$secret: String` on the rotate document (edit then restore) makes
4 tests fail: the two contract guards plus both rotate tests that send the mutation - the harness
refuses the document with `GraphQL validation failed: Variable "$secret" of type "String" used in
position expecting type "String!"`. Drift cannot pass the suite.
