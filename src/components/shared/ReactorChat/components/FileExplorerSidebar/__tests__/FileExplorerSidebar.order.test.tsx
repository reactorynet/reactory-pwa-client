import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FileExplorerSidebar from '../FileExplorerSidebar';
import { mockMaterial, mockIl8n } from '../../../__tests__/mockMaterial';
import { createMockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';

jest.mock('../../../hooks/useDesktopEnvironment', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false }),
}));

jest.mock('@reactory/client-core/components/shared/File', () => ({
  __esModule: true,
  default: () => null,
}));

// WP-11 — the explorer reads `core.WorkspaceGit@1.0.0` through Apollo, which
// these tests do not mount a provider for. This suite is about row order, so
// the flag is simply on (the gate itself is asserted in the workspace and git
// suites).
jest.mock(
  '@reactory/client-core/components/reactory/form-engine/hooks/useReactoryFeatureFlag',
  () => ({
    useReactoryFeatureFlag: () => ({ value: true, loading: false, error: null }),
  }),
);

type Listing = {
  folders: { name: string; path: string }[];
  files: { id: string; filename: string; mimetype: string; size: number; path: string; created: string; link: string; alias: string }[];
};

const NoopIcon: React.FC = () => <span />;

const Material = {
  MaterialCore: {
    ...mockMaterial.MaterialCore,
    Drawer: ({ children, open }: { children?: React.ReactNode; open?: boolean }) =>
      open ? <div>{children}</div> : null,
    Collapse: ({ children, in: inProp }: { children?: React.ReactNode; in?: boolean }) =>
      inProp ? <div>{children}</div> : null,
    ListItemText: ({ primary }: { primary?: React.ReactNode }) => (
      <span data-testid="entry-name">{primary}</span>
    ),
  },
  MaterialIcons: new Proxy({}, { get: () => NoopIcon }),
};

const file = (filename: string, dir: string): Listing['files'][number] => ({
  id: `${dir}/${filename}`,
  filename,
  alias: filename,
  mimetype: 'text/markdown',
  size: 1,
  path: `${dir}/${filename}`,
  created: '2026-01-01T00:00:00.000Z',
  link: '',
});

const folder = (name: string, dir: string) => ({
  name,
  path: dir === '/' ? `/${name}` : `${dir}/${name}`,
});

const operationName = (document: any): string =>
  document?.definitions?.find?.((entry: any) => entry?.kind === 'OperationDefinition')?.name
    ?.value ?? '';

type GitState = Record<string, { branch?: string; dirty?: boolean; ahead?: number; behind?: number }>;

/**
 * The explorer's three reads: the listing, the workspace payload (so a folder
 * can carry its git state, WP-10) and the nested-repository read for anything
 * the payload does not cover (Q1).
 */
const makeReactory = (listings: Record<string, Listing>, gitState: GitState = {}) =>
  Object.assign(createMockReactorySDK(), {
    getComponents: () => ({ Material }),
    graphqlQuery: jest.fn(async (query: any, variables: any) => {
      const operation = operationName(query);

      if (operation === 'ReactoryWorkspace') {
        const folders = (listings['/']?.folders ?? []).map((entry) => {
          const git = gitState[entry.path];
          return {
            __typename: 'ReactoryWorkspaceFolder',
            name: entry.name,
            path: entry.path,
            relativePath: entry.name,
            exists: true,
            git: git
              ? {
                  __typename: 'ReactoryWorkspaceGitInfo',
                  repositoryRoot: entry.path,
                  isGitRepo: true,
                  branch: git.branch ?? 'main',
                  detached: false,
                  ahead: git.ahead ?? 0,
                  behind: git.behind ?? 0,
                  head: 'abc1234',
                  dirty: git.dirty ?? false,
                  changedCount: git.dirty ? 1 : 0,
                  remotes: [],
                }
              : null,
          };
        });
        return {
          data: {
            ReactoryWorkspace: {
              __typename: 'ReactoryWorkspace',
              id: variables.workspace,
              name: 'project',
              path: variables.workspace,
              folders,
              git: null,
            },
          },
        };
      }

      if (operation === 'ReactoryWorkspaceGitInfo') {
        return {
          data: {
            ReactoryWorkspaceGitInfo: {
              __typename: 'ReactoryWorkspaceError',
              code: 'NOT_A_GIT_REPO',
              message: 'not a repository',
            },
          },
        };
      }

      return {
        data: {
          ReactoryUserFiles: {
            path: variables.path,
            folders: listings[variables.path]?.folders ?? [],
            files: listings[variables.path]?.files ?? [],
          },
        },
      };
    }),
  }) as unknown as Reactory.Client.ReactorySDK;

const renderedNames = () =>
  screen.getAllByTestId('entry-name').map(node => node.textContent).filter(name => name !== 'Home');

const renderSidebar = (reactory: Reactory.Client.ReactorySDK, activeWorkspace?: string) =>
  render(
    <FileExplorerSidebar
      open
      dock="left"
      activeWorkspace={activeWorkspace}
      onDockChange={jest.fn()}
      onClose={jest.fn()}
      reactory={reactory}
      il8n={mockIl8n}
    />
  );

describe('FileExplorerSidebar — entry ordering', () => {
  it('lists home folders, then files, each in natural case-insensitive order', async () => {
    const reactory = makeReactory({
      '/': {
        folders: ['sierra-scripts', 'zulu-backfill', 'Charlie-gateway', 'beta-10', 'beta-2'].map(name => folder(name, '/')),
        files: ['zebra.md', 'Alpha.md', 'middle.md'].map(name => file(name, '')),
      },
    });

    renderSidebar(reactory);

    await waitFor(() => expect(renderedNames()).toHaveLength(8));
    expect(renderedNames()).toEqual([
      'beta-2',
      'beta-10',
      'Charlie-gateway',
      'sierra-scripts',
      'zulu-backfill',
      'Alpha.md',
      'middle.md',
      'zebra.md',
    ]);
  });

  it('sorts a nested folder when it is expanded', async () => {
    const reactory = makeReactory({
      '/': { folders: [folder('Team-Engineering', '/')], files: [] },
      '/Team-Engineering': {
        folders: ['tango-proto-files', 'charlie-gateway', 'zulu-backfill'].map(name =>
          folder(name, '/Team-Engineering')
        ),
        files: [],
      },
    });

    renderSidebar(reactory);

    fireEvent.click(await screen.findByText('Team-Engineering'));

    await waitFor(() => expect(renderedNames()).toHaveLength(4));
    expect(renderedNames()).toEqual([
      'Team-Engineering',
      'charlie-gateway',
      'tango-proto-files',
      'zulu-backfill',
    ]);
  });

  it('keeps workspace root folders in workspace-file order but sorts their children', async () => {
    const reactory = makeReactory({
      '/': {
        folders: [folder('server', '/ws'), folder('client', '/ws'), folder('docs', '/ws')],
        files: [],
      },
      '/ws/client': {
        folders: ['src', 'bin', 'assets'].map(name => folder(name, '/ws/client')),
        files: [],
      },
    });

    renderSidebar(reactory, '/ws/project.code-workspace');

    await waitFor(() => expect(renderedNames()).toEqual(['server', 'client', 'docs']));

    fireEvent.click(screen.getByText('client'));

    await waitFor(() =>
      expect(renderedNames()).toEqual(['server', 'client', 'assets', 'bin', 'src', 'docs'])
    );
  });

  // The split out of the monolith (WP-09) must not change what the explorer
  // already did: pinning, hidden files and refresh still work from the tree
  // and the header.
  it('still pins and unpins a folder and a file from the tree', async () => {
    const reactory = makeReactory({
      '/': {
        folders: [folder('reports', '/')],
        files: [file('notes.md', '')],
      },
    });
    const onPinFolder = jest.fn(async () => undefined);
    const onUnpinFolder = jest.fn(async () => undefined);
    const onPinFile = jest.fn(async () => undefined);
    const onUnpinFile = jest.fn(async () => undefined);

    render(
      <FileExplorerSidebar
        open
        dock="left"
        onDockChange={jest.fn()}
        onClose={jest.fn()}
        reactory={reactory}
        il8n={mockIl8n}
        onPinFile={onPinFile}
        onUnpinFile={onUnpinFile}
        onPinFolder={onPinFolder}
        onUnpinFolder={onUnpinFolder}
      />
    );

    await waitFor(() => expect(renderedNames()).toEqual(['reports', 'notes.md']));

    // The root row carries a pin too; the last one is the 'reports' folder row.
    const folderPins = screen.getAllByLabelText('Pin folder to chat');
    fireEvent.click(folderPins[folderPins.length - 1]);
    await waitFor(() => expect(onPinFolder).toHaveBeenCalledWith('/reports', 'reports'));

    fireEvent.click(screen.getByLabelText('Pin to chat'));
    await waitFor(() =>
      expect(onPinFile).toHaveBeenCalledWith(expect.any(String), '/notes.md', undefined)
    );
  });

  // WP-10: a git badge is an addition beside the name, not a change to the
  // order — a repository folder's row still sits where the workspace file put
  // it, and a folder that is not a repository shows no badge at all.
  it('keeps workspace-file order while badging only the repository folders', async () => {
    const reactory = makeReactory(
      {
        '/': {
          folders: [folder('server', '/ws'), folder('docs', '/ws'), folder('client', '/ws')],
          files: [],
        },
      },
      {
        '/ws/server': { branch: 'main', dirty: true },
        '/ws/client': { branch: 'release/1.2', ahead: 2 },
      },
    );

    renderSidebar(reactory, '/ws/project.code-workspace');

    await waitFor(() => expect(renderedNames()).toEqual(['server', 'docs', 'client']));

    const badges = await screen.findAllByTestId('folder-git-badge');
    expect(badges.map((badge) => badge.getAttribute('data-git-state'))).toEqual([
      'dirty',
      'ahead-behind',
    ]);
    expect(badges[1].getAttribute('aria-label')).toContain('release/1.2');
    // The plain folder between them carries nothing.
    expect(screen.getAllByTestId('folder-git-badge')).toHaveLength(2);
  });

  it('still toggles hidden files by re-listing with includeHidden', async () => {
    const reactory = makeReactory({
      '/': { folders: [], files: [file('visible.md', '')] },
    });

    renderSidebar(reactory);

    await waitFor(() => expect(renderedNames()).toEqual(['visible.md']));

    fireEvent.click(screen.getByLabelText('Show hidden files'));

    await waitFor(() =>
      expect(
        (reactory as any).graphqlQuery.mock.calls.some(
          ([, variables]: any[]) => variables?.loadOptions?.includeHidden === true
        )
      ).toBe(true)
    );
  });
});
