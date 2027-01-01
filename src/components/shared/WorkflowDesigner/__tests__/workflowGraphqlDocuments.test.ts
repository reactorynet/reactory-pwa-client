/**
 * Every GraphQL document the workflow screens send must exist in the server's
 * schema: each operation, argument and selected field.
 *
 * The schema is the snapshot in `../__schema__/reactory-core.graphql`, written
 * by `yarn schema:sync <server checkout>` from the server's `.graphql` files.
 * The test fails when the snapshot is missing.
 *
 * A stale snapshot is caught in one way only: set REACTORY_SCHEMA_SOURCE to a
 * server checkout on the branch this client is built against, and the test
 * rebuilds the schema from it and fails when the two differ. Without it that
 * comparison is reported as skipped, by name, with a warning.
 */
import fs from 'fs';
import path from 'path';
import { GraphQLSchema, lexicographicSortSchema, parse, printSchema, validate } from 'graphql';

import apiGraphql from '../../../../api/graphql';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const serverSchema = require('../../../../../scripts/schema/serverSchema.js');

const CLIENT_SRC = path.resolve(__dirname, '../../../..');

/** The folders whose screens send workflow operations. */
const SCREEN_ROOTS = [
  path.join(CLIENT_SRC, 'components/shared/WorkflowDesigner'),
  path.join(CLIENT_SRC, 'components/shared/WorkflowWidgets'),
];

/**
 * Files that hold GraphQL text no screen sends: sample step configurations a
 * workflow author can copy, run by a workflow's own GraphQL step.
 */
const NOT_SENT_BY_A_SCREEN = new Set([
  path.join(CLIENT_SRC, 'components/shared/WorkflowDesigner/components/Steps/examples.ts'),
]);

const isSourceFile = (file: string) => /\.(ts|tsx)$/.test(file) && !/\.(test|spec)\.(ts|tsx)$/.test(file) && !file.endsWith('.d.ts');

const sourceFiles = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['__tests__', '__schema__', 'examples', 'node_modules'].includes(entry.name)) return [];
      return sourceFiles(full);
    }
    return isSourceFile(full) && !NOT_SENT_BY_A_SCREEN.has(full) ? [full] : [];
  });

interface SentDocument {
  where: string;
  text: string;
}

/** Template literals that start with an operation keyword: gql`...` and plain `...` strings alike. */
const OPERATION_LITERAL = /`(\s*(?:query|mutation|subscription|fragment)\b[^`]*)`/g;

const documentsIn = (file: string): SentDocument[] => {
  const source = fs.readFileSync(file, 'utf8');
  const found: SentDocument[] = [];
  for (const match of source.matchAll(OPERATION_LITERAL)) {
    const line = source.slice(0, match.index).split('\n').length;
    found.push({ where: `${path.relative(CLIENT_SRC, file)}:${line}`, text: match[1] });
  }
  return found;
};

/**
 * Workflow documents the client API sends for screens: the legacy start used
 * by form commands whose id begins with "workflow". The rest of src/api is
 * not a workflow screen and is not checked here.
 */
const apiDocuments: SentDocument[] = Object.entries((apiGraphql as any).mutations.System as Record<string, string>)
  .map(([key, text]) => ({ where: `api/graphql/index.ts mutations.System.${key}`, text }));

const sentDocuments: SentDocument[] = [...SCREEN_ROOTS.flatMap(sourceFiles).flatMap(documentsIn), ...apiDocuments];

describe('workflow screens send only what the server schema has', () => {
  let schema: GraphQLSchema;

  beforeAll(() => {
    schema = serverSchema.loadSnapshotSchema();
  });

  it('has the server schema snapshot', () => {
    expect(schema.getQueryType()?.getFields().workflows).toBeDefined();
    expect(schema.getMutationType()?.getFields().createWorkflowSchedule).toBeDefined();
  });

  it('finds the documents the screens send', () => {
    // A guard against a check that passes because it found nothing.
    expect(sentDocuments.length).toBeGreaterThanOrEqual(20);
    const operations = sentDocuments.map((doc) => doc.text);
    for (const name of ['CreateWorkflowSchedule', 'StartWorkflow', 'StartWorkflowLegacy', 'GetWorkflowSchedules', 'GetMyWorkflowSchedules', 'GetActiveWorkflowInstances']) {
      expect(operations.some((text) => text.includes(name))).toBe(true);
    }
  });

  it.each(sentDocuments.map((doc) => [doc.where, doc] as const))('%s is valid against the schema', (_where, doc) => {
    // An interpolated document cannot be checked; write it out in full.
    expect(doc.text).not.toMatch(/\$\{/);
    const errors = validate(schema, parse(doc.text)).map((error) => error.message);
    expect(errors).toEqual([]);
  });

  const source = process.env.REACTORY_SCHEMA_SOURCE;
  if (source) {
    it(`matches the schema of the server checkout in REACTORY_SCHEMA_SOURCE (${source})`, () => {
      const fromServer = serverSchema.buildServerCoreSdl(source);
      const snapshot = printSchema(lexicographicSortSchema(serverSchema.loadSnapshotSchema()));
      if (fromServer.trim() !== snapshot.trim()) {
        throw new Error(`The schema snapshot differs from ${source}. Run: yarn schema:sync ${source}`);
      }
    });
  } else {
    const notChecked = 'NOT CHECKED: the snapshot was not compared with a server checkout, so a stale snapshot would pass. '
      + 'Set REACTORY_SCHEMA_SOURCE to a server checkout to compare.';
    beforeAll(() => {
      // eslint-disable-next-line no-console
      console.warn(notChecked);
    });
    it.skip(notChecked, () => undefined);
  }
});
