import {
  PACKAGE_FIELDS,
  PROGRAMMES_QUERY,
  PROGRAMMES_ROOT_FIELD,
  PROGRAMME_FIELDS,
  PROGRAMME_QUERY,
  PROGRAMME_ROOT_FIELD,
  graphQLErrorMessage,
  normaliseProgramme,
  programmeListVariables,
  readProgrammeResult,
  readProgrammesResult,
} from '../documents';

/**
 * The wire contract, pinned.
 *
 * The SDL is the server's
 * (`reactory-express-server/src/modules/reactory-reactor/graphql/schema/ReactorProgramme.graphql`);
 * it is transcribed here field by field, because a field the document selects
 * but the type does not have is a validation failure at run time, and a field the
 * type has but the document drops is a feature that silently never renders.
 */

/** Every field of `ReactorWorkflowProgrammePackage`, from the SDL. */
const SDL_PACKAGE_FIELDS = [
  'id',
  'title',
  'dependsOn',
  'state',
  'attempt',
  'dispatchId',
  'childInstanceId',
  'dispatchedAt',
  'lastProgressAt',
  'completedAt',
  'prUrl',
  'mergedSha',
  'status',
  'outcomeSource',
  'lastError',
];

/** Every field of `ReactorWorkflowProgramme`, from the SDL. */
const SDL_PROGRAMME_FIELDS = [
  'programmeId',
  'name',
  'description',
  'state',
  'ownerEmail',
  'childWorkflowId',
  'slaMinutes',
  'maxAttempts',
  'counts',
  'packages',
  'createdAt',
  'updatedAt',
  'completedAt',
  'pausedAt',
  'abortedAt',
  'notificationChannel',
  'notifiedEvent',
];

/** `ReactorProgrammeStateCount`. */
const SDL_STATE_COUNT_FIELDS = ['state', 'count'];

const select = (document: string, field: string): boolean =>
  new RegExp(`(^|[\\s{])${field}\\b`, 'm').test(document);

describe('the programme GraphQL documents', () => {
  it('uses the root field names the schema declares - lower case `programme` / `programmes`', () => {
    expect(PROGRAMME_ROOT_FIELD).toBe('programme');
    expect(PROGRAMMES_ROOT_FIELD).toBe('programmes');

    expect(PROGRAMME_QUERY).toMatch(/programme\s*\(\s*programmeId:\s*\$programmeId\s*\)/);
    expect(PROGRAMMES_QUERY).toMatch(/programmes\s*\(\s*state:\s*\$state\s*,\s*limit:\s*\$limit\s*\)/);
  });

  it('declares exactly the variables the root field takes', () => {
    expect(PROGRAMME_QUERY).toContain('query WorkflowProgrammeExplorerDetail($programmeId: String!)');
    expect(PROGRAMMES_QUERY).toContain(
      'query WorkflowProgrammeExplorerList($state: String, $limit: Int)',
    );
    // `state` is nullable and the resolver clamps `limit` to 1-200.
    expect(PROGRAMME_QUERY).not.toContain('$limit');
    expect(PROGRAMMES_QUERY).not.toContain('$programmeId');
  });

  it('selects every field of ReactorWorkflowProgramme', () => {
    SDL_PROGRAMME_FIELDS.forEach((field) => {
      expect(select(PROGRAMME_FIELDS, field)).toBe(true);
      expect(select(PROGRAMME_QUERY, field)).toBe(true);
      expect(select(PROGRAMMES_QUERY, field)).toBe(true);
    });
  });

  it('selects every field of ReactorWorkflowProgrammePackage', () => {
    SDL_PACKAGE_FIELDS.forEach((field) => {
      expect(select(PACKAGE_FIELDS, field)).toBe(true);
      expect(select(PROGRAMME_QUERY, field)).toBe(true);
      expect(select(PROGRAMMES_QUERY, field)).toBe(true);
    });
  });

  it('selects both fields of ReactorProgrammeStateCount', () => {
    SDL_STATE_COUNT_FIELDS.forEach((field) => {
      expect(select(PROGRAMME_FIELDS, field)).toBe(true);
    });
    expect(PROGRAMME_FIELDS).toMatch(/counts\s*\{\s*state\s+count\s*\}/);
  });

  it('is read-only: no mutation is sent from this surface', () => {
    [PROGRAMME_QUERY, PROGRAMMES_QUERY].forEach((document) => {
      expect(document).not.toMatch(/\bmutation\b/);
      ['createProgramme', 'pauseProgramme', 'resumeProgramme', 'abortProgramme', 'rearmProgrammePackage'].forEach(
        (mutation) => {
          expect(document).not.toContain(mutation);
        },
      );
    });
  });

  it('drops an unset state and limit instead of sending nulls', () => {
    expect(programmeListVariables(null, undefined)).toEqual({});
    expect(programmeListVariables('paused', undefined)).toEqual({ state: 'paused' });
    expect(programmeListVariables(null, 50)).toEqual({ limit: 50 });
    expect(programmeListVariables('active', 25)).toEqual({ state: 'active', limit: 25 });
  });
});

describe('reading the answers', () => {
  const rawProgramme = {
    programmeId: 'p-1',
    name: 'Programme',
    state: 'active',
    ownerEmail: 'owner@example.com',
    counts: [{ state: 'running', count: 2 }],
    packages: [
      { id: 'wp-01', state: 'succeeded', dependsOn: [], attempt: 1 },
      { id: 'wp-02', state: 'running', dependsOn: ['wp-01'], childInstanceId: 'instance-2' },
    ],
  };

  it('keeps the package order the server sent', () => {
    const programme = normaliseProgramme(rawProgramme);
    expect(programme?.packages?.map((pkg) => pkg.id)).toEqual(['wp-01', 'wp-02']);
  });

  it('fills the defaults a nullable field can leave out', () => {
    const programme = normaliseProgramme(rawProgramme);
    const second = programme?.packages?.[1];
    expect(second?.dependsOn).toEqual(['wp-01']);
    expect(second?.prUrl).toBeNull();
    expect(second?.lastError).toBeNull();
    expect(programme?.counts).toEqual([{ state: 'running', count: 2 }]);
  });

  it('reads a `programme` answer that is null as "not here", not as a refusal', () => {
    expect(readProgrammeResult({ data: { programme: null } })).toEqual({ missing: true });
    expect(readProgrammeResult({ data: { programme: null } }).error).toBeUndefined();
  });

  it('carries a raised refusal back as a message to classify', () => {
    const outcome = readProgrammeResult({
      errors: [{ message: 'This programme belongs to another user.' }],
    });
    expect(outcome.error).toBe('This programme belongs to another user.');
    expect(outcome.missing).toBeUndefined();
  });

  it('reads a `programmes` answer as the array the server returned', () => {
    const outcome = readProgrammesResult({ data: { programmes: [rawProgramme] } });
    expect(outcome.programmes).toHaveLength(1);
    expect(outcome.programmes?.[0].programmeId).toBe('p-1');
    expect(outcome.error).toBeUndefined();
  });

  it('treats an unreadable list payload as an error rather than an empty list', () => {
    const outcome = readProgrammesResult({ data: { programmes: null } });
    expect(outcome.programmes).toBeUndefined();
    expect(outcome.error).toBeTruthy();
  });

  it('finds the refusal message wherever Apollo put it', () => {
    expect(graphQLErrorMessage([{ message: 'from errors array' }])).toBe('from errors array');
    expect(graphQLErrorMessage({ graphQLErrors: [{ message: 'from graphQLErrors' }] })).toBe(
      'from graphQLErrors',
    );
    expect(graphQLErrorMessage({ message: 'from a thrown Error' })).toBe('from a thrown Error');
    expect(graphQLErrorMessage(null)).toBe('');
  });
});
