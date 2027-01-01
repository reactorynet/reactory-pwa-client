# GitConfiguration (shared component, WP-08)

The git configuration screen for the open workspace: the git remotes of its
folders, the host derived from each remote, and the wallet credential bound to
that host. Decision **Q3** of
`reactory-data/profiles/reactor/personas/reactor/workspace/specs/2026-12-31-workspace-definition-and-git-plan.md`,
design detail in `2026-12-31-user-secret-wallet.md` §5.2 and §4.3.

Registered as `core.GitConfiguration@1.0.0` (USER, ADMIN).

## Files

| File | What it does |
|---|---|
| `GitConfiguration.tsx` | The screen: reads `ReactoryWorkspace` (WP-04) and the wallet list (WP-06), renders a row per remote, opens the wallet editor, revokes through the wallet. |
| `GitRemoteRow.tsx` | One remote: name, host, bound wallet label (or "Set token"), "Use an existing token", "Remove token". |
| `GitConfigDialog.tsx` | The dialog the chat opens: takes the workspace path, wraps the screen. |
| `remotes.ts` | Pure helpers: host from `webUrl`, host normalisation, wallet entries per host, row building, default selection. |
| `documents.ts` | The workspace query (WP-04 read model) and its union narrowing. |
| `messages.ts` | `reactor.client.gitConfiguration.*` strings and the WP-04 error-code map. |
| `types.ts`, `index.ts` | Types and exports. |
| `__tests__/` | Six suites - see `__tests__/GitConfiguration.test_plan.md`. |

## It is a pure consumer of the wallet

- **Reads** `ReactoryUserSecrets` (metadata only - the server never sends a
  value back).
- **Writes** through the wallet's own mutations: `ReactorySaveUserSecret` (from
  WP-06's `SecretEditorDialog`) and `ReactoryRevokeUserSecret` ("Remove token").
- **Stores nothing.** Nothing is written to the workspace folder, `.git/config`,
  `~/.git-credentials` or an `.env`. There is no store, no cache and no file
  write path in this folder.

The binding is **derived**, not stored: a wallet entry is bound to a host when it
is an active git credential (`GIT_HOST_TOKEN` or `PAT`) whose `host` is that
host, most recently used first. That is the same resolution WP-07's runner does
when a caller sends no `credentialRef`, so the screen and the git operations
agree without either of them keeping a binding. The choice the user makes here
is reported through `onCredentialChange(host, credentialRef)` - that is what
WP-10 sends on as `credentialRef`.

## What it never shows

- **A raw remote URL.** The query selects `webUrl` (the browsable https page
  WP-04 strips credentials from) and never `url`; the row model has no field for
  a URL at all. A remote with no web page shows "No web host" and offers no
  token for it.
- **A secret value.** Not in the row, not in the editor (masked input, opens
  empty), not in an error. Errors are mapped from the server's `code`; the
  server's own `message` is never rendered.

## Material and translation

Material comes from `reactory.getComponents(['material-ui.Material'])` (the
`FileExplorerSidebar` pattern), so the component renders with the app's MUI
bundle and with the stubs in the tests. Every string is `il8n.t(key, {
defaultValue })` under `reactor.client.gitConfiguration.*`; the wallet's own
strings are reused from WP-06 rather than restated.

## Note on WP-06's editor

`SecretEditorDialog` gained one optional prop, `defaultHost`, so "Set token" can
open it for a remote's host (the ticket's criterion 2). It is additive: the
wallet does not pass it and the prop is ignored in `rotate` mode.
