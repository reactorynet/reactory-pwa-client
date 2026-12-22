# ReactorChat loading flow audit

Date: 2026-12-22. Baseline: `5bc8a831`, branch `bugfix/reactor-chat-navigation-loading`.

## Implementation update (2026-12-22)

The existing bugfix branch was fast-forwarded to fetched `origin/master` at
`48f13cfab070b3d4046bd3c21dfefa740f2740a5` before implementation. This includes the
previous PR and the plugin update; no submodule changes were discarded.

The findings below are the **original baseline audit**, not current failures.
The follow-up replaces component navigation flags and persona cache adoption
with `useChatNavigation`, a route/scope/lifecycle-owned controller. Explicit
selections take precedence; probes and creations cannot redirect after being
superseded. Display queries are independent. Unknown persona URLs can still
load their explicit session. Failed probes no longer create conversations.

Conversation/catalog/creation/handshake reads have a 30-second deadline;
failures expose retry UI. The underlying request may continue on the network,
but an expired read cannot later commit through the settled deadline promise.
Catalog requests are lifecycle-cancelled and retryable. Capability sync no
longer blocks create or resume. Earlier/archived history, vars and attachment
refreshes are generation-fenced. Persona changes enrich the selected session
instead of adopting a cached alternative. Missing optional session metadata
is cleared instead of inherited from the outgoing session.

The integration suite now has 26 passing cases, including all 16 original
audit cases plus timeout/retry, late responses, StrictMode component mounts,
browser back/forward, empty-list creation, catalog retry, A-B-A paging,
superseded creation, host scope change and metadata isolation. Live browser
smoke testing remains outstanding. Legacy direct-hook consumers retain their
existing persona/cache behaviour unless they opt into managed selection.

## Original scope and verification

Reviewed URL restoration, history/FAB selection, persona selection/cache, auto-resume, new/transfer/child/parent sessions, initial conversation reads, earlier/archived history, attachment refreshes, error handling and SSE establishment.

Added `__tests__/chatLoadingFlowAudit.test.tsx`. It mounts the real ReactorChat component, usePersonas and useChatFactory inside MemoryRouter. Presentation components, unrelated services, GraphQL and transport are mocked. Async responses are explicitly controlled. These are desired-behaviour assertions, not assertions that bless defects.

Result: **15 failures, one passing control**. The existing three focused suites still pass (**30 tests**). Previous green hook-level tests did not exercise actual component routing, manual-navigation guards and cache reconciliation. No live browser reproduction was performed. No runtime changes or PR updates made in this audit. The existing dirty plugin submodule was left untouched.

## Reproduced findings

### 1. Parent navigation permanently locks manual navigation (high)

`ReactorChat.tsx:1795–1804`: handleNavigateToParent sets `isManualNavigation.current = true` and never clears it. After child -> parent, history selection refuses subsequent clicks; the URL loader also refuses work. The mounted-component test ends at `?sessionId=parent` after selecting `wanted`.

### 2. Releasing a ref does not retry a skipped URL load (high)

`ReactorChat.tsx:1067–1094, 1245–1276`: the URL effect returns while the manual flag is true. The flag remains held while cross-persona history refresh finishes, even after the transcript is loaded. Change the URL during this wait, then finish the refresh: clearing the ref causes no render/effect dependency change. The URL says `wanted`; the transcript remains `selected`.

A long/hung display-list request also blocks history selection, unnecessarily coupling navigation to the panel's data fetch.

### 3. Auto-resume uses obsolete route/state and survives unmount (high)

`ReactorChat.tsx:1097–1188`: async work captures queryParams, selectedPersona, chatState and pathname before awaiting Promise.all. There is no cleanup/cancellation or post-await route identity check. URL changes are not effect dependencies. Reproductions:

- Start persona-only resume probe; explicitly open `wanted`; release the old probe. It navigates back to `old-latest`.
- Start the probe; unmount ReactorChat; navigate elsewhere; release the probe. It navigates back into chat.

The hook's request generation cannot prevent these: the stale component continuation initiates a NEW load/navigation, which is treated as latest.

### 4. Persona cache overwrites an explicitly loaded conversation (high)

`ReactorChat.tsx:183–190, 1055–1065, 1960–1987`; `hooks/useChatFactory.tsx:2849–2890`.

Cache A's session, switch to B, open a child B session, then return to a different parent owned by A. The loaded parent's persona triggers reconciliation to A, exposing A's cached session. The unconditional existingSession effect overwrites the requested parent, regardless of the current route or successful load. Test: URL `parent-a`, transcript `cached-a`. The permanently held parent flag prevents repair in this case.

Cache is a second session-selection authority and is keyed only by persona, not explicit session/host scope. The amended persona check in the first fix does not guard the separate cache-adoption effect.

### 5. Missing session response leaves the previous transcript without an error (high)

`hooks/useChatFactory.tsx:4321–4328, 4581–4592`; `hooks/graphql/useGraph.ts:410–418`.

A null/undefined conversation response falls through as a successful Promise<void>, clears the skeleton, and keeps the outgoing transcript. Reproduced by loading `original` then resolving `missing` with null. The SDK uses cache-only reads when offline (`src/api/ReactoryApi.tsx:1417–1424`), making empty offline reads relevant as well as missing/deleted sessions.

Thrown/union errors also resolve the public load promise after onError, so callers cannot distinguish successful load, failure or supersession. No explicit target-scoped load error/retry state exists.

### 6. Failed resume probe is interpreted as no conversations (high)

`hooks/useChatFactory.tsx:3424–3450`; `ReactorChat.tsx:1158–1178`.

The probe catches an error and returns null. Auto-init interprets null as absence and creates a new chat. Test confirms startChatSession is called after a simulated network failure. Failure must be distinct from an authoritative empty result.

### 7. Display-list latency prevents auto-resume (medium)

`ReactorChat.tsx:1130–1140`: Promise.all couples the history-panel display query to the resume probe. A successful probe identifying `latest` does not load it while the display request is pending. UI has no chat-loading skeleton yet, because loadChat has not started.

### 8. Older/archived reads can contaminate a different session (high)

`hooks/useChatFactory.tsx:6081–6153, 6167–6233`: history paging callbacks capture sessionId for fetching but apply results to whatever prevState exists on resolution. No session/generation guard exists on success or error. Both tests reproduce foreign messages being prepended to `wanted` after leaving `original`.

The global per-hook loading booleans also serialize unrelated sessions. A session-id-only fix is insufficient for A-B-A navigation or same-session refresh; use a generation check.

### 9. Removing sessionId for the same persona does not run resume logic (medium)

`ReactorChat.tsx:1097–1109, 1188`: the effect is driven by persona/list identities, not route changes, and the persona-only loaded ref suppresses subsequent attempts. Navigating from a selected session to the same persona-only route leaves an implicit conversation and no concrete session URL. This is a route-consistency gap; the exact desired policy (keep current versus resume latest) should be explicit.

### 10. Failed New Chat can strand an earlier loading skeleton (high)

`hooks/useChatFactory.tsx:2149–2155, 3720–3766, 4586–4592`.

Begin a load, supersede with New Chat, fail creation, then resolve the old load. The old generation cannot clear chatLoading, and newChat only clears opBusy. The transcript stays hidden. The successful New Chat path is a passing control because its subsequent load happens to clear the flag.

### 11. Selecting the same session cannot recover it (medium)

`ReactorChat.tsx:509–510, 1227–1231`: both history/FAB paths treat ID equality as proof the session is loaded and current. The same history entry does not re-fetch even as an explicit recovery action. This is a recovery/design gap that helps explain why switching away and back is necessary.

### 12. Unknown URL persona silently blocks an explicit session (medium)

`hooks/usePersonas.ts:116–128`; `ReactorChat.tsx:1085–1088`.

When personaId is absent from the catalog, no active persona is selected. The new readiness guard prevents the explicit conversation read, rather than showing a resolution error or obtaining its authoritative owner. Test confirms no getConversation call.

### 13. No recovery for an indefinitely pending conversation read (high)

`hooks/useChatFactory.tsx:4322, 4607–4627`: a never-settling GraphQL promise holds the same-session shared promise and skeleton indefinitely. Fake-timer test advances two minutes and finds neither transcript nor retry UI. Same-session deduplication needs bounded request lifetime and explicit retry semantics, without indiscriminate retry loops.

## Additional code risks (not independently reproduced in this audit)

- New-session initialization still **awaits** capability synchronization (`useChatFactory.tsx:2794–2800, 2837`), unlike the repaired resume path. This prolongs the manual-navigation lock for create/transfer/auto-init.
- SSE resume handshake failure is only logged; an unexpected response is ignored (`useChatFactory.tsx:4557–4579`). RetryConnection rearms an existing transport rather than retrying the failed conversation fetch. Cached SSE restoration records a session as re-established before success; resetting a ref after failure does not itself schedule another effect.
- Persona fetching has no cancellation, generation check or retry interface (`usePersonas.ts`). StrictMode can issue overlapping catalog requests; late responses can reset selection. The prior fix's readiness gate makes catalog failure a blocker for explicit session loading.
- Auto-init marks the persona list as loaded before completion; its guard is not keyed by host useCase/edges. Host scope changes can therefore be skipped even though they are dependencies.
- Several non-history async writes are not session-scoped: attachment/vars refresh in ReactorChat, refreshSessionAttachments and upload follow-ups in useChatFactory. Their late results can update the wrong session's metadata.
- Session replacement spreads prior state and selectively replaces fields. Missing files/folders/systemPrompt retain outgoing values; title/model/context metadata can also remain stale. Side-panel fallback is persona-cached, so an intentionally empty server panel may resurrect another session's panel.

## Recommended repair design

Do not add another blanket loading boolean or loosen guards independently.

1. **One navigation coordinator:** explicit URL/user intent takes priority over auto-resume and cache. Every intent receives a generation/token. Handlers express intent instead of independently navigating, selecting personas and invoking loads.
2. **Observable target-scoped state:** track requestedSessionId separately from displayed/loadedSessionId, with resolving-persona, probing, loading, ready and error states. Same ID is not proof of readiness. Expose a dedicated load retry.
3. **Cancellation everywhere:** cancel auto-resume on route/persona/host changes and unmount; recheck ownership after each await. Cache may initialize an unselected session but must never replace an explicit target.
4. **Independent reads:** display-list refresh must not gate transcript loading. Probe failures must not create sessions. Bound hanging reads and fence late responses after timeout/retry.
5. **Consistent session adoption:** all load/create/cache/reset paths update active identity, generation, loading status and transport ownership together. Apply the same ownership checks to earlier/archived history and metadata refreshes.
6. **Integration verification:** make this audit suite green, add out-of-order A-B-A, browser back/forward and host-scope cases, retain existing isolation tests, then smoke-test against the real app and backend.

This audit is evidence for a follow-up correction, not a claim the current PR resolves all loading behaviour.
