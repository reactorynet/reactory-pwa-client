#!/usr/bin/env node
/**
 * Writes the snapshot of the server's core GraphQL schema that the client's
 * workflow schema check validates against.
 *
 *   yarn schema:sync [path to reactory-express-server]
 *
 * The path defaults to $REACTORY_SERVER. Check out the server branch the
 * client is built against first (for this client branch, the server branch of
 * the same name), then commit the updated snapshot with the client change that
 * needs it.
 */
import { execFileSync } from 'child_process';
import fs from 'fs';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { SNAPSHOT_PATH, buildServerCoreSdl } = require('./serverSchema.js');

const serverRoot = process.argv[2] || process.env.REACTORY_SERVER;
if (!serverRoot) {
  console.error('Usage: yarn schema:sync <path to reactory-express-server> (or set REACTORY_SERVER)');
  process.exit(1);
}

const git = (...args) => {
  try {
    return execFileSync('git', ['-C', serverRoot, ...args], { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
};

const sdl = buildServerCoreSdl(serverRoot);
const header = [
  '# Snapshot of the reactory-express-server core GraphQL schema. Do not edit.',
  `# Written by yarn schema:sync from branch ${git('rev-parse', '--abbrev-ref', 'HEAD')}, commit ${git('rev-parse', '--short=10', 'HEAD')}.`,
  '',
].join('\n');

fs.writeFileSync(SNAPSHOT_PATH, `${header}${sdl}\n`);
console.log(`Wrote ${SNAPSHOT_PATH}`);
