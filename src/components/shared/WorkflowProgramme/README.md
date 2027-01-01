# WorkflowProgramme — the visual explorer for a workflow programme

`core.WorkflowProgrammeExplorer@1.0.0`

A programme is a dependency graph of work packages that the reconciler
(`reactor.WorkflowProgrammeReconciler@1.0.0` → `reactor.WorkflowProgrammeService@1.0.0`)
advances every minute. This surface shows it: the programmes you may see, the
packages as a sequence, the child instance of an expanded package, and the
**read-only designer pane** for that instance.

It is **read-only**. Programme control (`createProgramme`, `pauseProgramme`,
`resumeProgramme`, `abortProgramme`, `rearmProgrammePackage`) is deliberately not
wired — see [Follow-ups](#follow-ups).

## Mount it

```tsx
// by FQN, from an app route or a form
<ReactoryComponent
  fqn="core.WorkflowProgrammeExplorer@1.0.0"
  props={{ programmeId: 'workspace-git-feature-wp-01-wp-11-60684fe3' }}
/>

// or directly, when you already hold the SDK
import WorkflowProgrammeExplorer from '@reactory/client-core/components/shared/WorkflowProgramme';

<WorkflowProgrammeExplorer reactory={reactory} programmeId={programmeId} />
```

`wrapWithApi: true`, so a consumer supplies `programmeId` and nothing else. The
same component is opened from the **WorkflowCommander** ("Programmes" action,
next to the designer).

### Props

| Prop | Type | Default | Meaning |
| --- | --- | --- | --- |
| `reactory` | SDK | injected | The SDK (`wrapWithApi`). |
| `il8n` | translator | – | Every string falls back to its English default. |
| `programmeId` | string | – | Deep link: open this programme straight away. |
| `state` | string | – | Initial state filter, sent to the server as `programmes(state:)`. |
| `limit` | number | – | `programmes(limit:)`; the server clamps to 1–200 (default 25). |
| `pollIntervalMs` | number | `15000` | Poll interval for the open programme. `0` turns polling off. |
| `mode` | `'dark' \| 'light'` | `'dark'` | Colour mode of the host. |
| `height` | number \| string | `'100%'` | Height of the surface; the sequence scrolls inside it. |
| `title` | string | `Workflow programmes` | Heading. |
| `onProgrammeChange` | `(id \| null) => void` | – | The reader picked a programme (or went back to the list). |
| `onOpenInstance` | `(instanceId, packageId) => void` | – | An instance node was clicked. |
| `autoSelectSingle` | boolean | `true` | When the caller can see exactly one programme, open it. |

## What it does

1. **Choose a programme** — `programmes(state, limit)`. Name, state, owner,
   counts by state, updated. Selecting one reads `programme(programmeId)`.
2. **The sequence** — the packages in **programme order**, each state legible by
   colour **and** icon **and** word, with a dependency edge for every `dependsOn`
   (the rail is marked when the edge is to the adjacent package, and every
   `dependsOn` gets its own edge element).
3. **Expand a package** — a package with a `childInstanceId` expands to its child
   **workflow instance** node (shortened id + package `status`). A `dispatching`
   package with no instance yet says "starting…"; a package with neither shows no
   expand control.
4. **The read-only designer pane** — clicking an instance node opens
   `core.WorkflowInstanceInspector@1.0.0` with `instanceId = childInstanceId`. That
   pane is the platform's own: it renders `<WorkflowDesigner mode="instance" />`
   (always read-only) plus the Overview / Steps / Data / Logs tabs. **No second
   instance view exists in this folder.** The inspector is resolved by FQN at run
   time (`reactory.getComponents(['core.WorkflowInstanceInspector@1.0.0'])`), so
   this module never imports the designer.
5. **Live-ish refresh** — `programme(programmeId)` is polled every 15 s while the
   document is visible, and the interval is disarmed the moment the programme
   settles (`completed` / `failed` / `aborted`). A manual Refresh sits in the
   header, which also shows when the view last read the programme.

## Ownership

**The server decides who sees what, and the client does not second-guess it.**

- `programmes(state, limit)` is filtered in the database query: every programme
  for an administrative role (`ADMIN`, `SUPERADMIN`, `DEVELOPER`), the caller's
  own otherwise. The list renders exactly the array that came back — there is no
  client-side owner filter, and a test feeds it a mixed-owner list to prove it.
- `programme(programmeId)` answers `null` for an id that does not exist and
  **raises** for another owner's programme. A refusal renders as an error panel,
  never as an empty page: "you may not see this" and "this does not exist" do not
  look the same.

Ownership is **per programme** (`ownerEmail`); a package has no owner field and
the reconciler dispatches every child in the programme owner's context. Per-package
ownership would be a server change (see Follow-ups).

## Layout

```
WorkflowProgramme/
  WorkflowProgrammeExplorer.tsx   the surface + its ComponentDefinition (FQN registration)
  components/
    ProgrammeList.tsx             programmes() list, state filter, counts, owner
    ProgrammeHeader.tsx           name, state, owner, counts, sla, attempts, times, freshness
    PackageSequence.tsx           the sequence + dependency edges + expanded instance nodes
    PackageNode.tsx               one package: state, title, attempt, errors, PR, merge
    InstanceNode.tsx              the child instance node (and the "starting…" note)
    StateChip.tsx                 one state, legible three ways (colour + icon + word)
  hooks/
    useProgrammes.ts              programmes(state, limit) — as the server returned it
    useProgramme.ts               programme(programmeId) + polling + refresh
    usePackageExpand.ts           the expanded set + the package → instance join
  documents.ts                    the two GraphQL documents + readers
  messages.ts                     reactor.client.workflowProgramme.* + refusal mapping
  states.ts                       the state palette and the terminal-state predicate
  format.ts                       timestamps, instance-id and SHA shortening
  types.ts  index.ts  __tests__/  README.md
```

## Tests

```bash
yarn jest src/components/shared/WorkflowProgramme
```

- `WorkflowProgrammeExplorer.test.tsx` — criteria 1–7 end to end against a fake
  server (list, sequence, expansion, the inspector, polling, the header, and a
  mixed-owner list / a refusal).
- `documents.contract.test.ts` — the field list pinned against the SDL, and the
  readers (including "null is not a refusal").
- `messages.test.ts` — refusal classification and the state palette.
- `packageExpand.test.ts` — the package → instance join and the formatters.
- `registration.test.ts` — the FQN, the roles, the registry and catalogue entries,
  and the WorkflowCommander entry.

## Follow-ups (deliberately not in v1)

- **Programme control**: `createProgramme`, `pauseProgramme`, `resumeProgramme`,
  `abortProgramme`, `rearmProgrammePackage`. A refusal from these is *data*
  (`ok: false`, `code`, `reason`), not an exception, and a rearm must carry the
  merge evidence (`mergedSha` or `prUrl`) — worth its own ticket.
- **The route** (`/workflows/programmes`, `/workflows/programmes/:programmeId`)
  lives in the **server** repo,
  `src/data/clientConfigs/reactory/routes/index.ts`. An operator can add it with
  the `addApplicationRoute` tool, or a one-line change:

  ```ts
  {
    key: 'workflow-programmes',
    title: 'Workflow Programmes',
    path: '/workflows/programmes/:programmeId?',
    componentFqn: 'core.WorkflowProgrammeExplorer@1.0.0',
    componentProps: { programmeId: '${params.programmeId}' },
    // a programme owner is an ordinary user
    roles: ['USER', 'ADMIN', 'WORKFLOW_ADMIN', 'WORKFLOW_OPERATOR'],
  },
  ```

- **Per-package ownership**, if it is ever wanted — a server change
  (`IWorkflowProgrammePackage.ownerUserId`, honoured by `listProgrammes`), not a
  client filter.
- **Multi-attempt instance history per package** — v1 shows the current
  `childInstanceId` and notes the attempt count.
