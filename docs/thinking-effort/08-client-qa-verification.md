# Client QA correction verification — 2026-12-26

Scope: client worktree `client-thinking-effort`, branch `feat/thinking-effort-controls`, starting HEAD `73bf8846`. No backend/editor changes, live-checkout changes, provider calls, push, merge or deployment. Parent-owned documents 06/07 are not included in this commit.

## Implemented

- Central creation single-flight shared by thinking setup, Send and existing initialization consumers. Creation owns initialized state; null, abandoned, unmounted and navigated completions cannot adopt a session. SSE and non-SSE covered. New Chat clears captured model override as well as UI state.
- Exclusive model mutations, confirmed canonical pair adoption, union-error rejection, visible failures and unchanged confirmed state on failed reset. Per-session pending writes also fence reloads and A–B–A navigation. Rapid second selection is blocked, not queued/optimistically displayed.
- Shared operation ownership coordinates model, creation and thinking writes; dependent text/audio sends are blocked during unresolved settings writes. Old operation release cannot clear a newer owner's busy state. Thinking save holds ownership through its authoritative refresh.
- Exact document-06 `ReactorEffectiveThinking` query with effective enabled/effort/budget/automatic, overall source, field sources and explanation. Preference and effective values refresh after save/reset. Missing API/failed load is recoverable and does not allow blind overwrite. Unknown capability remains distinct from explicitly unsupported.
- Keyed session/provider/model draft isolation; capability changes reload. Distinct loading/saving/creation status; retry; labelled controls; corrected empty effort selection to display “Use default”; responsive stacking and live status.

Backend API was initially absent while parallel backend work was in progress; this was communicated without deviating from the contract. Rechecked backend worktree schema at completion: exact signature and all requested fields now exist. This is schema inspection, not an executed server integration test.

## Reproduction and regression evidence

Before implementation, new real `useChatFactory` lifecycle tests reproduced two failures: Create+Send issued two initialization mutations; model selection optimistically changed the displayed pair before confirmation. Existing QA report and both probe files were inspected (probes are backend-specific and were not rerun by the client owner).

Final broad client run: **71 suites, 906 tests passed**, exit 0. Includes 18 new hook lifecycle tests, expanded ThinkingControls tests, real GraphQL wrapper contract tests, existing session isolation/loading/SSE/tool/voice/UI suites. Hook tests mount the real factory with mocked transport boundaries, not a mocked ensureSession function.

All runs used macOS Seatbelt `test/thinking-effort/deny-network.sb` with `(deny network*)`. A TCP connection probe returned `EPERM`. No test required outbound/provider access. No assertions were weakened or baseline tests skipped. One intermediate broader run exposed a persona-change/load interaction introduced by these changes; implementation was corrected and the original test now passes.

```sh
sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/jest \
  --config jest.config.ts --runInBand --no-coverage \
  --testPathPattern='ReactorChat/.*\.(test|spec)\.'

sandbox-exec -f test/thinking-effort/deny-network.sb node test/thinking-effort/browser-check.cjs
sandbox-exec -f test/thinking-effort/deny-network.sb node_modules/.bin/tsc \
  --project test/thinking-effort/tsconfig.json --pretty false
```

Real Chromium, bundled production component and real Apollo client with an in-memory link: **320, 768, 1280 px pass**, no horizontal overflow; keyboard effort selection, Apply and Reset; authoritative refresh; labelled controls and live status; no page errors. Browser request routing additionally aborts all URLs. Fixture never contacts a server. This is not screen-reader, contrast-audit, full application, or deployed API evidence.

Changed-source/test/browser-fixture TypeScript configuration: **passes, exit 0**, including typed DOM matchers. Full app `tsc --noEmit --incremental false --pretty false`: still five missing `plugins/reactory-core/demographic-form` imports in Demographics files, matching Quinn's baseline; no changed-file diagnostics. `git diff --check` passes.

## Coverage — explicit limits

Broad 906-test run, Istanbul, scoped to these four modules:

| Module | Lines | Branches |
|---|---:|---:|
| ThinkingControls.tsx | 100% | 89.51% |
| useConversationOperations.ts | 100% | 85.71% |
| useChatFactory.tsx (whole existing ~6,500-line hook) | 51.63% | 41.42% |
| useGraph.ts (whole existing transport wrapper) | 74.43% | 40.43% |

The broad coverage command **exits nonzero**: aggregate branches 44.75%, below the unchanged 50% global gate. All tests pass; this does NOT meet the requested 80% whole-module target for the two large existing modules. A focused four-suite run (86 passing tests) scoped to ThinkingControls and the new operation guard passes the existing gate, with 88.30% / 85.71% branches respectively. No coverage exclusions or threshold reductions were applied.

Supplementary changed-branch-location calculation (Istanbul branch locations beginning on `git diff --unified=0` added lines): factory 102/127 = 80.31%, GraphQL wrapper 17/19 = 89.47%. This is a changed-location metric, not whole-module coverage and not a substitute for the table above.

To reproduce broad coverage, append to the broad Jest command (replace `--no-coverage`):

```sh
--coverage \
--collectCoverageFrom=src/components/shared/ReactorChat/components/ThinkingControls.tsx \
--collectCoverageFrom=src/components/shared/ReactorChat/hooks/useConversationOperations.ts \
--collectCoverageFrom=src/components/shared/ReactorChat/hooks/useChatFactory.tsx \
--collectCoverageFrom=src/components/shared/ReactorChat/hooks/graphql/useGraph.ts \
--coverageDirectory=/tmp/fran-thinking-coverage \
--coverageReporters=text --coverageReporters=json --coverageReporters=json-summary
```

## Remaining acceptance gates / ownership

- **Backend owner:** configured blank-session reuse, durable cross-tab/worker turn locks, authorization and effective execution parity. Client lifecycle tests cannot establish database or multi-worker correctness. No server persistence/turn/provider claims are made.
- **Cross-stack QA:** execute the shared effective API against the completed backend, saved preferences, refresh/reset and actual session reuse; validate deployed schema/version compatibility. Old servers with no capability metadata remain explanatory-only; servers advertising thinking but lacking effective API show a retryable error.
- **Coverage:** whole factory/GraphQL modules remain below target; broad scoped global coverage gate fails as disclosed.
- **Accessibility:** automated browser keyboard/layout checks pass; assistive technology and full application accessibility review remain.
- **Build:** baseline demographic-plugin imports still block full client TypeScript build.

Verification logs were captured under `/tmp/fran-thinking-{before,broad-final,final-tests,controls-final,browser,tsc,test-types}.log`; generated coverage/build artifacts were not staged. Durable commands and results are recorded here; raw logs are not required for reproduction.
