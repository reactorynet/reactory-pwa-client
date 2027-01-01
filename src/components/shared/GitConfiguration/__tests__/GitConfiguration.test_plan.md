# GitConfiguration test plan (WP-08)

Spec: `reactory-data/profiles/reactor/personas/reactor/workspace/specs/2026-12-31-user-secret-wallet.md`
§5.2 (the git configuration screen) and §4.3 (git config, server side).

The screen is a **pure consumer** of the user secret wallet (WP-06): it reads
wallet metadata, writes through `ReactorySaveUserSecret` /
`ReactoryRevokeUserSecret`, and stores nothing of its own.

## Suites

| Suite | What it proves |
|---|---|
| `GitConfiguration.test.tsx` | Behaviour, driven through the real components with the wallet's fake server and the WP-04 fake workspace read. Covers acceptance criteria 1-4 plus the error arms. |
| `GitConfigDialog.test.tsx` | The dialog the chat opens: title, remotes, close, the workspace path it reads, the empty-workspace message, closed state, and that the `credentialRef` choice reaches the consumer. |
| `remotes.test.ts` | Pure helpers: host from `webUrl`, host normalisation, wallet entries per host, row building, default selection. |
| `documents.contract.test.ts` | The wire contract: the workspace query validates against the WP-04 schema, selects `webUrl` and never `url`, and the wallet documents the screen sends stay WP-05 valid. |
| `messages.test.ts` | Every WP-04 error code maps to a sentence, and an unknown code never renders the server's own message. |
| `registration.test.ts` | `core.GitConfiguration@1.0.0` FQN, roles, `wrapWithApi`, `COMPONENT_INDEX.yaml`, `components/shared/index.tsx`, `components/index.tsx`. |

## Acceptance criteria -> tests

1. **Remotes with host only, no raw URL, no token** -
   `the remotes it shows > renders a workspace's remotes with the host only - no raw URL and no token`
   (the fake payload deliberately carries `url: https://<token>@github.com/acme/secret-repo.git`,
   and the test asserts neither the URL, the token, nor `https://` is in the DOM),
   plus `does not even ask the server for a remote's raw url` (the document does
   not select `url`), and the same assertion at the dialog level in
   `GitConfigDialog.test.tsx`.
2. **"Set token" opens the editor prefilled with host + kind, saving binds the row** -
   `setting a token > opens the wallet editor prefilled with the host and kind, then shows the bound label`
   (asserts the `host` input value is `github.com`, the kind select is
   `GIT_HOST_TOKEN`, the mutation carries `kind`/`host`, the wallet entry exists
   afterwards and the row shows `Using GitHub token` with no `Set token`
   button), plus `reports the chosen credentialRef to the parent`.
3. **"Remove token" revokes and the row returns to "Set token"** -
   `removing a token > revokes the wallet entry and the row returns to "Set token"`
   (asserts one `ReactoryRevokeUserSecret` call with the wallet key, the entry
   marked revoked, and the row unbound again).
4. **An existing wallet entry for the host can be selected** -
   `an existing wallet entry for the host > binds the entry the wallet already holds instead of creating a new one`
   (two entries for `github.com`, the select lists both, choosing the other
   rebinds the host, and no save/rotate mutation is sent), plus
   `reports the selected wallet key to the parent` and
   `ignores a wallet entry for a different host, and a revoked one`.
5. **Catalogue and exports** - `registration.test.ts`.
6. **Tests cover 1-4** - the suites above.

## Invariants held throughout

- No secret value is ever rendered: the wallet answers metadata only, the query
  selects no secret field, and the tests assert the typed token is not in the DOM.
- No raw remote URL is ever rendered: the row model has no field for one
  (`remotes.test.ts > never carries a raw url`).
- Nothing is written to disk by the screen - there is no file, git-config or
  env write path in the component, and no such call exists to assert.
- Material comes from `reactory.getComponents(['material-ui.Material'])`; the
  tests use WP-06's `createWalletMaterial()` stubs, which keep only the semantics
  the components rely on (`Dialog` renders children only while open, `Button` is
  a `<button>`, `Select`/`MenuItem` are a real `<select>`/`<option>`).
