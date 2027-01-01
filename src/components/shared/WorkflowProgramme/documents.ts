/**
 * The GraphQL documents the explorer sends.
 *
 * Both are the server's own read contract
 * (`reactory-express-server/src/modules/reactory-reactor/graphql/schema/ReactorProgramme.graphql`,
 * resolvers in `graphql/resolvers/ReactorProgramme.ts`):
 *
 *   programme(programmeId: String!): ReactorWorkflowProgramme
 *   programmes(state: String, limit: Int): [ReactorWorkflowProgramme!]!
 *
 * The query names are lower-case (`programme`, `programmes`) - that is the root
 * field name in the SDL, and the operation names below are only labels.
 *
 * Three properties of the contract shape these documents:
 *
 *  - Every field of `ReactorWorkflowProgramme` and
 *    `ReactorWorkflowProgrammePackage` is selected. The type exposes no
 *    `childInputDefaults` and no per-package `input`, so there is nothing to
 *    withhold: the read contract is already the safe one.
 *  - `programmes(state, limit)` is filtered **in the server's query** ("their
 *    own, or every programme for an administrative role"). `state` and `limit`
 *    are the only filters the client sends; the list it renders is exactly what
 *    came back, in the order it came back.
 *  - There is no mutation here. Programme control (`createProgramme`,
 *    `pauseProgramme`, `resumeProgramme`, `abortProgramme`,
 *    `rearmProgrammePackage`) exists in the schema and is deliberately not
 *    wired in v1 - this surface is read-only.
 *
 * `__tests__/documents.contract.test.ts` pins the field list against the SDL.
 */

import type { Programme, ProgrammePackage, ProgrammeStateCount } from './types';

/** `ReactorWorkflowProgrammePackage` - every field the type exposes. */
export const PACKAGE_FIELDS = `
  id
  title
  dependsOn
  state
  attempt
  dispatchId
  childInstanceId
  dispatchedAt
  lastProgressAt
  completedAt
  prUrl
  mergedSha
  status
  outcomeSource
  lastError
`;

/** `ReactorWorkflowProgramme` - every field the type exposes. */
export const PROGRAMME_FIELDS = `
  programmeId
  name
  description
  state
  ownerEmail
  childWorkflowId
  slaMinutes
  maxAttempts
  counts {
    state
    count
  }
  packages {
    ${PACKAGE_FIELDS}
  }
  createdAt
  updatedAt
  completedAt
  pausedAt
  abortedAt
  notificationChannel
  notifiedEvent
`;

/** `programmes(state, limit)` - the programmes the caller may see. */
export const PROGRAMMES_QUERY = `
  query WorkflowProgrammeExplorerList($state: String, $limit: Int) {
    programmes(state: $state, limit: $limit) {
      ${PROGRAMME_FIELDS}
    }
  }
`;

/** `programme(programmeId)` - one programme, or an error when it is another owner's. */
export const PROGRAMME_QUERY = `
  query WorkflowProgrammeExplorerDetail($programmeId: String!) {
    programme(programmeId: $programmeId) {
      ${PROGRAMME_FIELDS}
    }
  }
`;

export const PROGRAMMES_ROOT_FIELD = 'programmes';
export const PROGRAMME_ROOT_FIELD = 'programme';

/**
 * The message a GraphQL failure carried, whichever way it arrived.
 *
 * `reactory.graphqlQuery` returns `{ errors }` when Apollo answered with errors,
 * and throws when the network or Apollo itself failed; the resolver's message is
 * on `graphQLErrors[0].message` (or `errors[0].message`). Only the message is
 * used, and only to classify the refusal - it is never rendered.
 */
export const graphQLErrorMessage = (error: any): string => {
  if (!error) return '';
  if (Array.isArray(error)) return String(error[0]?.message ?? '');
  if (Array.isArray(error.graphQLErrors) && error.graphQLErrors.length > 0) {
    return String(error.graphQLErrors[0]?.message ?? '');
  }
  if (Array.isArray(error.errors) && error.errors.length > 0) {
    return String(error.errors[0]?.message ?? '');
  }
  return String(error.message ?? '');
};

export interface ProgrammeOutcome {
  /** Present when the server returned a programme. */
  programme?: Programme;
  /** True when the id does not exist (or is not visible): the contract's `null`. */
  missing?: boolean;
  /** The raw refusal text, for classification only. */
  error?: string;
}

export interface ProgrammesOutcome {
  programmes?: Programme[];
  /** The raw refusal text, for classification only. */
  error?: string;
}

const normalisePackage = (pkg: any): ProgrammePackage => ({
  id: String(pkg?.id ?? ''),
  title: pkg?.title ?? null,
  dependsOn: Array.isArray(pkg?.dependsOn) ? pkg.dependsOn.map((d: any) => String(d)) : [],
  state: String(pkg?.state ?? ''),
  attempt: typeof pkg?.attempt === 'number' ? pkg.attempt : null,
  dispatchId: pkg?.dispatchId ?? null,
  childInstanceId: pkg?.childInstanceId ?? null,
  dispatchedAt: pkg?.dispatchedAt ?? null,
  lastProgressAt: pkg?.lastProgressAt ?? null,
  completedAt: pkg?.completedAt ?? null,
  prUrl: pkg?.prUrl ?? null,
  mergedSha: pkg?.mergedSha ?? null,
  status: pkg?.status ?? null,
  outcomeSource: pkg?.outcomeSource ?? null,
  lastError: pkg?.lastError ?? null,
});

const normaliseCounts = (counts: any): ProgrammeStateCount[] =>
  Array.isArray(counts)
    ? counts.map((c: any) => ({ state: String(c?.state ?? ''), count: Number(c?.count ?? 0) }))
    : [];

/** `ReactorWorkflowProgramme`, with the package order the server sent preserved. */
export const normaliseProgramme = (raw: any): Programme | null => {
  if (!raw || typeof raw !== 'object' || !raw.programmeId) return null;
  return {
    programmeId: String(raw.programmeId),
    name: String(raw.name ?? raw.programmeId),
    description: raw.description ?? null,
    state: String(raw.state ?? ''),
    ownerEmail: raw.ownerEmail ?? null,
    childWorkflowId: raw.childWorkflowId ?? null,
    slaMinutes: typeof raw.slaMinutes === 'number' ? raw.slaMinutes : null,
    maxAttempts: typeof raw.maxAttempts === 'number' ? raw.maxAttempts : null,
    counts: normaliseCounts(raw.counts),
    packages: Array.isArray(raw.packages) ? raw.packages.map(normalisePackage) : [],
    createdAt: raw.createdAt ?? null,
    updatedAt: raw.updatedAt ?? null,
    completedAt: raw.completedAt ?? null,
    pausedAt: raw.pausedAt ?? null,
    abortedAt: raw.abortedAt ?? null,
    notificationChannel: raw.notificationChannel ?? null,
    notifiedEvent: raw.notifiedEvent ?? null,
  };
};

/** Read one arm of a `programme(programmeId)` response. */
export const readProgrammeResult = (result: any): ProgrammeOutcome => {
  const errors = Array.isArray(result?.errors) ? result.errors : [];
  if (errors.length > 0) return { error: graphQLErrorMessage(errors) };

  const raw = result?.data?.[PROGRAMME_ROOT_FIELD];
  // The contract answers `null` for an id that does not exist. It never answers
  // `null` for another owner's programme - that is refused, above.
  if (raw === null || raw === undefined) return { missing: true };

  const programme = normaliseProgramme(raw);
  return programme ? { programme } : { error: 'invalid programme payload' };
};

/** Read a `programmes(state, limit)` response. */
export const readProgrammesResult = (result: any): ProgrammesOutcome => {
  const errors = Array.isArray(result?.errors) ? result.errors : [];
  if (errors.length > 0) return { error: graphQLErrorMessage(errors) };

  const raw = result?.data?.[PROGRAMMES_ROOT_FIELD];
  if (!Array.isArray(raw)) return { error: 'invalid programme list payload' };

  const programmes = raw
    .map(normaliseProgramme)
    .filter((programme: Programme | null): programme is Programme => programme !== null);
  return { programmes };
};

/** The variables a `programmes` read sends. `undefined` is dropped, not sent as null. */
export const programmeListVariables = (state?: string | null, limit?: number): Record<string, unknown> => {
  const variables: Record<string, unknown> = {};
  if (state) variables.state = state;
  if (typeof limit === 'number') variables.limit = limit;
  return variables;
};
