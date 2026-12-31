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
const { Kind, buildASTSchema, buildSchema, lexicographicSortSchema, parse, printSchema } = require('graphql');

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

/** A repeated type definition becomes an extension of the first one. */
const EXTENSION_KIND = {
  [Kind.OBJECT_TYPE_DEFINITION]: Kind.OBJECT_TYPE_EXTENSION,
  [Kind.INTERFACE_TYPE_DEFINITION]: Kind.INTERFACE_TYPE_EXTENSION,
  [Kind.INPUT_OBJECT_TYPE_DEFINITION]: Kind.INPUT_OBJECT_TYPE_EXTENSION,
  [Kind.ENUM_TYPE_DEFINITION]: Kind.ENUM_TYPE_EXTENSION,
  [Kind.UNION_TYPE_DEFINITION]: Kind.UNION_TYPE_EXTENSION,
  [Kind.SCALAR_TYPE_DEFINITION]: Kind.SCALAR_TYPE_EXTENSION,
};
const MEMBERS = { fields: 'name', values: 'name', types: 'name' };

/**
 * Merges SDL documents the way the server's makeExecutableSchema does: a
 * type declared in more than one file (several files declare `type Query`)
 * is one type with the members of all of them, the first declaration's
 * description kept, and a member declared twice kept once.
 */
const mergeTypeDefs = (sources) => {
  const seenTypes = new Set();
  const seenMembers = new Map(); // type name -> Set of member names
  const seenDirectives = new Set();
  const definitions = [];
  for (const source of sources) {
    for (const definition of parse(source).definitions) {
      if (definition.kind === Kind.DIRECTIVE_DEFINITION) {
        if (seenDirectives.has(definition.name.value)) continue;
        seenDirectives.add(definition.name.value);
        definitions.push(definition);
        continue;
      }
      const name = definition.name && definition.name.value;
      if (!name || !(definition.kind in EXTENSION_KIND || Object.values(EXTENSION_KIND).includes(definition.kind))) {
        definitions.push(definition);
        continue;
      }
      const members = seenMembers.get(name) || new Set();
      seenMembers.set(name, members);
      const merged = { ...definition };
      for (const key of Object.keys(MEMBERS)) {
        if (!Array.isArray(definition[key])) continue;
        merged[key] = definition[key].filter((member) => {
          const memberName = member.name ? member.name.value : undefined;
          if (memberName === undefined || members.has(`${key}:${memberName}`)) return false;
          members.add(`${key}:${memberName}`);
          return true;
        });
      }
      if (definition.kind in EXTENSION_KIND) {
        if (seenTypes.has(name)) {
          merged.kind = EXTENSION_KIND[definition.kind];
          delete merged.description;
        } else {
          seenTypes.add(name);
        }
      }
      definitions.push(merged);
    }
  }
  return { kind: Kind.DOCUMENT, definitions };
};

/**
 * The core schema of the server checkout at `serverRoot`, printed in a stable
 * order, built with `graphql` alone.
 */
const buildServerCoreSdl = (serverRoot) => {
  const typesDir = path.join(serverRoot, CORE_TYPES_DIR);
  const sources = coreTypeFileNames(serverRoot).map((name) => fs.readFileSync(path.join(typesDir, `${name}.graphql`), 'utf8'));
  const schema = buildASTSchema(mergeTypeDefs([ROOT_TYPES, ...sources]));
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
  mergeTypeDefs,
  loadSnapshotSchema,
  readSnapshotSdl,
};
