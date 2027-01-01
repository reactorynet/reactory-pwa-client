import {
  buildRemoteRows,
  hostFromWebUrl,
  normalizeHost,
  resolveSelectedKey,
  secretsForHost,
} from '../remotes';
import { makeUserSecret } from './gitConfigHarness';
import type { WorkspaceInfo } from '../types';

describe('hostFromWebUrl', () => {
  it('takes the hostname out of a web page url', () => {
    expect(hostFromWebUrl('https://github.com/acme/secret-repo')).toBe('github.com');
    expect(hostFromWebUrl('https://gitlab.example.com:8443/acme/repo')).toBe('gitlab.example.com');
    expect(hostFromWebUrl('GitHub.com/acme/repo')).toBe('github.com');
  });

  it('is null when the remote has no browsable page', () => {
    expect(hostFromWebUrl(null)).toBeNull();
    expect(hostFromWebUrl('')).toBeNull();
    expect(hostFromWebUrl(undefined)).toBeNull();
  });
});

describe('normalizeHost', () => {
  it('compares what a user types with what webUrl gives', () => {
    expect(normalizeHost('GitHub.com')).toBe('github.com');
    expect(normalizeHost('https://github.com/acme/repo')).toBe('github.com');
    expect(normalizeHost('github.com/')).toBe('github.com');
    expect(normalizeHost('  github.com. ')).toBe('github.com');
    expect(normalizeHost(null)).toBe('');
  });
});

describe('secretsForHost', () => {
  const githubA = makeUserSecret({
    key: 'github-pat',
    label: 'GitHub token',
    host: 'github.com',
    lastUsedAt: '2026-12-30T12:00:00.000Z',
  });
  const githubB = makeUserSecret({
    key: 'github-work',
    label: 'Work token',
    host: 'GitHub.com',
    lastUsedAt: '2026-12-01T08:00:00.000Z',
  });
  const gitlab = makeUserSecret({ key: 'gitlab-pat', label: 'GitLab', host: 'gitlab.com' });
  const revoked = makeUserSecret({ key: 'old', label: 'Old', host: 'github.com', revoked: true });
  const apiKey = makeUserSecret({ key: 'openai', label: 'OpenAI', kind: 'API_KEY', host: 'github.com' });

  it('keeps the active git credentials of that host, most recently used first', () => {
    const rows = secretsForHost([githubB, githubA, gitlab, revoked, apiKey], 'github.com');
    expect(rows.map((row) => row.key)).toEqual(['github-pat', 'github-work']);
  });

  it('has nothing for a host with no entry, or for no host at all', () => {
    expect(secretsForHost([githubA], 'bitbucket.org')).toEqual([]);
    expect(secretsForHost([githubA], null)).toEqual([]);
    expect(secretsForHost(null, 'github.com')).toEqual([]);
  });
});

describe('buildRemoteRows', () => {
  const workspace: WorkspaceInfo = {
    id: '/tmp/demo.code-workspace',
    name: 'demo',
    path: '/tmp/demo.code-workspace',
    folders: [
      {
        name: 'Server',
        git: {
          remotes: [
            { name: 'origin', webUrl: 'https://github.com/acme/server' },
            { name: 'backup', webUrl: null },
          ],
        },
      },
      {
        name: 'Client',
        git: { remotes: [{ name: 'origin', webUrl: 'https://github.com/acme/client' }] },
      },
      { name: 'Docs', git: null },
    ],
    git: null,
  };

  it('gives one row per remote, keyed by folder so the same name in two repos stays two rows', () => {
    const rows = buildRemoteRows(workspace);
    expect(rows.map((row) => row.id)).toEqual([
      'Server:origin:github.com',
      'Server:backup:no-host',
      'Client:origin:github.com',
    ]);
    expect(rows[0]).toMatchObject({ name: 'origin', host: 'github.com', folder: 'Server' });
    expect(rows[1]).toMatchObject({ name: 'backup', host: null, folder: 'Server' });
  });

  it('never carries a raw url - the row model has no field for one', () => {
    const rows = buildRemoteRows(workspace);
    rows.forEach((row) => {
      expect(Object.keys(row).sort()).toEqual(['folder', 'host', 'id', 'name']);
    });
  });

  it('falls back to the workspace roll-up when no folder has a repository', () => {
    const rows = buildRemoteRows({
      ...workspace,
      folders: [{ name: 'Docs', git: null }],
      git: { remotes: [{ name: 'upstream', webUrl: 'https://gitlab.com/acme/rollup' }] },
    });
    expect(rows).toEqual([
      { id: 'workspace:upstream:gitlab.com', name: 'upstream', host: 'gitlab.com', folder: null },
    ]);
  });

  it('has no rows for no workspace, and de-duplicates a repeated remote', () => {
    expect(buildRemoteRows(null)).toEqual([]);
    const repeated = buildRemoteRows({
      ...workspace,
      folders: [
        {
          name: 'Server',
          git: {
            remotes: [
              { name: 'origin', webUrl: 'https://github.com/acme/server' },
              { name: 'origin', webUrl: 'https://github.com/acme/server' },
            ],
          },
        },
      ],
    });
    expect(repeated).toHaveLength(1);
  });
});

describe('resolveSelectedKey', () => {
  const rows = [
    makeUserSecret({ key: 'github-pat' }),
    makeUserSecret({ key: 'github-work' }),
  ];

  it('takes the parent\'s choice when it is one of the host\'s entries', () => {
    expect(resolveSelectedKey(rows, 'github-work')).toBe('github-work');
  });

  it('falls back to the newest entry, and to null when there is none', () => {
    expect(resolveSelectedKey(rows)).toBe('github-pat');
    expect(resolveSelectedKey(rows, 'gone')).toBe('github-pat');
    expect(resolveSelectedKey([], 'github-pat')).toBeNull();
  });
});
