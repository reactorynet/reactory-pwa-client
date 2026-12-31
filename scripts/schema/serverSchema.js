'use strict';
/**
 * Builds the GraphQL schema of the server's core module from a checkout of
 * reactory-express-server, the way the server assembles it: the `.graphql`
 * files listed in `src/modules/reactory-core/graph/types/index.ts`, in that
 * order, on top of empty root types.
 *
 * Used by `yarn schema:sync`, which writes the snapshot the client's workflow
 * schema check validates against, and by that check when
 * REACTORY_SCHEMA_SOURCE names a server checkout to compare the snapshot with.
 */
const fs = require('fs');
const path = require('path');
const { buildSchema, lexicographicSortSchema, printSchema } = require('graphql');

const SNAPSHOT_PATH = path.join(
  __dirname,
  '..',
  '..',
  'src',
  'components',
  'shared',
  'WorkflowDesigner',
  '__schema__',
  'reactory-core.graphql',
);

const CORE_TYPES_DIR = path.join('src', 'modules', 'reactory-core', 'graph', 'types');
const ROOT_TYPES = 'type Query { _: Boolean } type Mutation { _: Boolean } type Subscription { _: Boolean }';

/** The file names (without `.graphql`) the server's core type index loads, in order. */
const coreTypeFileNames = (serverRoot) => {
  const indexPath = path.join(serverRoot, CORE_TYPES_DIR, 'index.ts');
  const source = fs.readFileSync(indexPath, 'utf8');
  const call = source.match(/loadGraphQLTypeDefinitions\(\s*\[([\s\S]*?)\]/);
  if (!call) throw new Error(`No loadGraphQLTypeDefinitions([...]) list in ${indexPath}`);
  const withoutComments = call[1].replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const names = Array.from(withoutComments.matchAll(/['"]([^'"]+)['"]/g)).map((match) => match[1]);
  if (names.length === 0) throw new Error(`The type list in ${indexPath} is empty`);
  return names;
};

/**
 * The core schema of the server checkout at `serverRoot`, printed in a stable
 * order. Merged with makeExecutableSchema, as the server merges it: several
 * files declare `type Query` or `type Mutation` rather than extending them.
 */
const buildServerCoreSdl = (serverRoot) => {
  // Loaded here, not at the top: only the sync and the comparison need it.
  // eslint-disable-next-line global-require
  const { makeExecutableSchema } = require('@graphql-tools/schema');
  const typesDir = path.join(serverRoot, CORE_TYPES_DIR);
  const sources = coreTypeFileNames(serverRoot).map((name) => fs.readFileSync(path.join(typesDir, `${name}.graphql`), 'utf8'));
  const schema = makeExecutableSchema({ typeDefs: [ROOT_TYPES, ...sources] });
  return printSchema(lexicographicSortSchema(schema));
};

/** The snapshot's SDL without its header comment, or null when there is no snapshot. */
const readSnapshotSdl = () => {
  if (!fs.existsSync(SNAPSHOT_PATH)) return null;
  return fs.readFileSync(SNAPSHOT_PATH, 'utf8').replace(/^(#[^\n]*\n)+/, '');
};

/** The schema in the snapshot. Throws when the snapshot is missing or empty. */
const loadSnapshotSchema = () => {
  const sdl = readSnapshotSdl();
  if (!sdl || !sdl.trim()) {
    throw new Error(`No server schema snapshot at ${SNAPSHOT_PATH}. Run: yarn schema:sync <path to reactory-express-server>`);
  }
  return buildSchema(sdl);
};

module.exports = {
  SNAPSHOT_PATH,
  buildServerCoreSdl,
  coreTypeFileNames,
  loadSnapshotSchema,
  readSnapshotSdl,
};
