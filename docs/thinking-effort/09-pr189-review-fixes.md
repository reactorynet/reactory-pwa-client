# PR189 client review fixes — C1–C4 and CodeQL

## Scope

Worktree: `/Users/wweber/Source/reactory/worktrees/client-thinking-effort`.
Branch: `feat/thinking-effort-controls`; starting HEAD: `1c025c1b74c2cd50e2faee27010222037ada8c3b`.
Read GitHub reviews and inline comments via `gh pr view 189 --repo reactorynet/reactory-pwa-client --json reviews` and `gh api repos/reactorynet/reactory-pwa-client/pulls/189/comments --paginate`.
No backend or live-checkout edits, pushes, approvals, resolutions or merges.

## Disposition

- **C1 fixed:** initial/read-refresh failure enables only exact-session/provider/model Reset; Apply and inputs stay fail-closed. Reset explicitly forces `{}` and bypasses only the loaded-state check, not identity, busy, pending, reentrant or shared-operation guards. Old validation errors get actionable Reset text. Successful reset refreshes authoritative state before claiming success. Query/mutation explicitly use `errorPolicy: 'none'`, even if application defaults allow partial errors.
- **C1 regression/contract tests:** replaced impossible obsolete-effort success fixture with a real rejected-load regression; metadata-narrowing success regression keeps a still-valid saved value and discards an invalid unsaved draft. New contract suite uses real GraphQL execution (`SchemaLink`) and Apollo, not mocked `query`/`useApolloClient`: resolver rejection produces a real `graphQLErrors` envelope; Reset then refresh succeeds; authorization/registry errors stay failures; PR126 defaults + reset explanation preserves the existing effective shape. The contract fixture mirrors backend schema read from `graphql/schema/ReactorProviders.graphql`; it is not a deployed-backend integration test. Parent owns backend validation/runtime and stale-saved-preview protocol changes.
- **C2 addressed:** audit confirmed stream recovery already receives `agentBusy`, as do derived activity status and the agent toolwindow/FAB indicator. Documented these boundaries at consumers and corrected the exported `busy` contract and misleading recovery comment. Lifecycle regressions assert settings/model/creation operations make UI `busy` true without making `agentBusy` true. No agent-signal widening.
- **C3 fixed:** creation singleflight key is `(personaId, resetModel, contextFromSessionId)`. Same intent shares one promise, including reentrant callers; different intent rejects with `ConversationCreationConflict`. Explicit New Chat remains a navigation: it invalidates the older owner and creates its own reset-model/no-context session. Real `useChatFactory` regression starts New Chat during `ensureThinkingSession`, checks both request intents, and verifies abandoned results cannot adopt state or release the newer lock.
- **C4 fixed:** isolated operation-guard suite covers join/release, every differing intent, exclusion, stale ownership, rejection, unmount and default-argument `isPending`. Isolated coverage: **100% statements / 95% branches / 100% functions / 100% lines**, with all four thresholds enforced at 80%. Provider loading now propagates from `useProviders` through ToolsPanel to an accessible capabilities-loading placeholder, not “not configured”.
- **CodeQL fixed:** removed the unused `latest` helper from `thinkingLifecycle.test.tsx`. Remote CodeQL rerun awaits parent-coordinated push.

## Reproducible verification

All tests/typechecks/browser checks below ran under macOS Seatbelt `(deny network*)`.
A `net.connect(443, '1.1.1.1')` probe under the same policy returned **EPERM**.

```sh
sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/jest \
  --config jest.config.ts --runInBand --no-coverage \
  --testPathPattern='ReactorChat/.*\.(test|spec)\.'
# PASS: 73 suites, 920 tests

sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/jest \
  --config jest.config.ts --runInBand --coverage \
  --collectCoverageFrom=src/components/shared/ReactorChat/hooks/useConversationOperations.ts \
  --coverageDirectory=coverage/pr189-operations \
  --coverageReporters=text --coverageReporters=json-summary \
  --coverageThreshold='{"global":{"branches":80,"functions":80,"lines":80,"statements":80}}' \
  --testPathPattern='useConversationOperations.test'
# PASS: 1 suite / 7 tests; 100/95/100/100 coverage

sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/tsc \
  --project test/thinking-effort/tsconfig.json --pretty false
# PASS: includes both new test files

sandbox-exec -f test/thinking-effort/deny-network.sb node test/thinking-effort/browser-check.cjs
# PASS: 320/768/1280px, no overflow, keyboard select/apply/reset, Apollo refresh,
# labelled controls, live status

sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/tsc \
  --noEmit --incremental false --pretty false
# Exit 2: ONLY the five previously documented missing demographic-form imports
# in UserProfile DemographicsSection/useMyDemographics/utils. No changed-file errors.

git diff --check
# PASS
```

No full production build or deployed backend execution is claimed. Browser checks retain the existing fixture's scope, not a full accessibility audit. Parent coordinates backend PR126, push, PR replies and remaining integration/merge gates.
