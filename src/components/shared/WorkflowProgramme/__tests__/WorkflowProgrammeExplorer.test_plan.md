# Test plan — `core.WorkflowProgrammeExplorer@1.0.0`

Written before the tests, kept with them. Each case names the acceptance
criterion it protects.

## What is under test

| Unit | File | Covered by |
| --- | --- | --- |
| The surface (list → select → sequence → expand → instance → inspector) | `WorkflowProgrammeExplorer.tsx` | `WorkflowProgrammeExplorer.test.tsx` |
| The GraphQL documents and their readers | `documents.ts` | `documents.contract.test.ts` |
| Refusal classification and the state palette | `messages.ts`, `states.ts` | `messages.test.ts` |
| The package → instance join and the formatters | `hooks/usePackageExpand.ts`, `format.ts` | `packageExpand.test.ts` |
| The FQN registration and its wiring | `WorkflowProgrammeExplorer.tsx`, `src/components/index.tsx`, `COMPONENT_INDEX.yaml`, `components/shared/index.tsx`, `WorkflowCommander.tsx` | `registration.test.ts` |

## Harness

`programmeHarness.tsx` gives each test:

- a **fake server** for the two reads. `programmes()` answers the list the test
  set, in the order it was set; `programme(id)` answers the programme, `null`
  (the contract's "not here"), or **throws** `This programme belongs to another
  user.` (what the resolver does for another owner's programme);
- a **Material stub** that keeps only the semantics the surface relies on:
  `Dialog` renders its children only while open, `Button`/`IconButton` are real
  buttons, `Chip` renders its `icon` and `label`, `Link` is a real `<a>`, and
  every `data-*`/`aria-*` attribute passes through (so state, kind and order are
  assertable without reading colours);
- a **stub for `core.WorkflowInstanceInspector@1.0.0`** that records the props it
  was mounted with.

## Cases

### Criterion 1 — choose a programme

1. The list shows name, state, owner and counts for each programme the server
   returned.
2. Selecting a row reads `programme(programmeId)` with that id and renders the
   header.
3. A deep-linked `programmeId` opens without a click.
4. The only programme the caller can see opens without a click.
5. Choosing a state re-asks the server (`{ state: 'paused' }`) and the rows stay
   exactly as the server answered — no local filtering.

### Criterion 2 — the sequence

6. The packages render in programme order (`wp-01`, `wp-02`, `wp-03`).
7. Every `dependsOn` gets an edge element; the rail between neighbours is marked
   when the dependency is the adjacent package.
8. All eight reconciler states render with a **word** and an **icon**, and the
   eight icons are distinct (no state relies on colour).
9. `prUrl` is a link, `mergedSha` (short), `attempt`, `outcomeSource`,
   `completedAt`/`lastProgressAt` and `lastError` are surfaced.
10. A programme with no packages says so instead of rendering an empty sequence.

### Criterion 3 — expansion

11. The instance node appears only after the package is expanded, and carries the
    shortened instance id and the package `status`.
12. A package with no `childInstanceId` has no expand control and says "Not
    dispatched yet".
13. A `dispatching` package says "Starting…" and offers no clickable instance.

### Criterion 4 — the read-only pane

14. Clicking an instance node resolves
    `core.WorkflowInstanceInspector@1.0.0` and mounts it with
    `instanceId = childInstanceId` and an `onClose`.
15. Closing returns to the sequence, still expanded.
16. A build without the inspector says so instead of failing on the click.

### Criterion 5 — refresh

17. The open programme is polled on the interval, always for the same id.
18. A terminal programme (`completed`) is never polled again.
19. The interval is disarmed on the answer that settles the programme (`failed`).
20. The manual Refresh reads again.

### Criterion 6 — the header

21. Name, state, owner, counts, SLA, max attempts, child workflow and the
    settle/pause/abort times are shown; a time that is absent is not shown.

### Criterion 7 — ownership is the server's answer

22. A mixed-owner list renders in the order given with each owner shown: nothing
    is filtered client-side.
23. A refusal from `programme()` renders as an error panel, not an empty page.
24. `null` from `programme()` reads as "no programme with that id", which is a
    different sentence from a refusal.
25. A list that could not be read shows the list error without hiding the open
    programme.

### Contract and registration

- The documents select every SDL field of `ReactorWorkflowProgramme` (17),
  `ReactorWorkflowProgrammePackage` (15) and `ReactorProgrammeStateCount` (2);
  they use the lower-case root fields and send no mutation.
- `null` is read as missing, not as a refusal; an unreadable list payload is an
  error, not an empty list.
- The FQN, roles and `wrapWithApi`; the registry entry, the catalogue entry, the
  shared export and the WorkflowCommander entry.
- The explorer never imports the designer: the pane is resolved by FQN.

## Deliberately not asserted

- **Colours.** Asserting `sx` values would pin the theme, not the behaviour. The
  palette is asserted by *distinctness* (`messages.test.ts`): eight states, eight
  icons.
- **Layout.** jsdom has no layout, and the sequence is a sequence, not a
  positioned graph.
- **The inspector's own rendering.** It is the platform's pane and has its own
  tests; this suite asserts only that it was mounted with the right instance id.
