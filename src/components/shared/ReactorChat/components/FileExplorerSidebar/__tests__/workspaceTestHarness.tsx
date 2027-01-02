import React from 'react';
import { mockMaterial, mockIl8n } from '../../../__tests__/mockMaterial';
import { createMockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';

/**
 * Test harness for the workspace-aware explorer.
 *
 * The explorer is driven by three GraphQL operations — `ReactoryUserFiles`,
 * `ReactoryWorkspace` and the `Reactory*Workspace*` mutations. `FakeWorkspaceServer`
 * answers all of them from one in-memory disk, so a test can assert both what
 * the client sent and what is left on "disk" (in particular that removing a
 * folder from a workspace leaves the folder itself alone — D5).
 */

const NoopIcon: React.FC = () => <span />;

/** Material mock: the shared one, plus working Dialog / Menu / Checkbox. */
export const Material = {
  MaterialCore: {
    ...mockMaterial.MaterialCore,
    Drawer: ({ children, open }: { children?: React.ReactNode; open?: boolean }) =>
      open ? <div data-testid="drawer">{children}</div> : null,
    Collapse: ({ children, in: inProp }: { children?: React.ReactNode; in?: boolean }) =>
      inProp ? <div>{children}</div> : null,
    ListItemText: ({ primary, secondary }: { primary?: React.ReactNode; secondary?: React.ReactNode }) => (
      <>
        <span data-testid="entry-name">{primary}</span>
        {secondary ? <span data-testid="entry-secondary">{secondary}</span> : null}
      </>
    ),
    Menu: ({ children }: any) => <div data-testid="menu">{children}</div>,
    MenuItem: ({ children, onClick, disabled, ...rest }: any) => (
      <button type="button" onClick={onClick} disabled={disabled} {...rest}>
        {children}
      </button>
    ),
    // MUI's Checkbox is a real input; the shared mock renders a div.
    Checkbox: ({ checked, onChange, inputProps, slotProps, disabled }: any) => (
      <input
        type="checkbox"
        aria-label={slotProps?.input?.['aria-label'] ?? inputProps?.['aria-label']}
        checked={!!checked}
        disabled={disabled}
        onChange={(event) => onChange?.(event)}
      />
    ),
    FormControlLabel: ({ control, label }: any) => (
      <label>
        {control}
        <span>{label}</span>
      </label>
    ),
    // The shared mock drops the props; the explorer's alerts carry a test id.
    Alert: ({ children, ...rest }: any) => (
      <div role="alert" {...rest}>
        {children}
      </div>
    ),
    // WP-10: the snackbar a git operation ends in renders its child when open.
    Snackbar: ({ children, open }: any) =>
      open ? <div data-testid="snackbar">{children}</div> : null,
  },
  MaterialIcons: new Proxy({}, { get: () => NoopIcon }) as any,
};

export const il8n = mockIl8n;

export const operationName = (document: any): string => {
  const definition = document?.definitions?.find?.(
    (entry: any) => entry?.kind === 'OperationDefinition',
  );
  return definition?.name?.value ?? '';
};

export const parentOf = (itemPath: string): string => {
  const index = itemPath.lastIndexOf('/');
  return index <= 0 ? '/' : itemPath.slice(0, index);
};

export const basename = (itemPath: string): string =>
  itemPath.slice(itemPath.lastIndexOf('/') + 1);

export interface GitFixture {
  branch?: string;
  dirty?: boolean;
  ahead?: number;
  behind?: number;
  detached?: boolean;
  head?: string;
  changedCount?: number;
  /** Web addresses of this repository's remotes (`ReactoryGitRemote.webUrl`). */
  remotes?: { name: string; webUrl?: string | null; protocol?: string | null }[];
  /**
   * The deployment's answer on ssh (`ReactoryWorkspaceGitInfo.sshAllowed`): true
   * on a desktop install, false on a hosted server. Left out = the server did
   * not say, which the explorer must treat as usable.
   */
  sshAllowed?: boolean;
}

export interface WorkspaceFixture {
  /** Absolute paths of the folders this workspace file lists, in file order. */
  folders: string[];
  /**
   * Labels the workspace file gives its entries, keyed by folder path. A folder
   * without one shows its own basename, as it does on the server.
   */
  names?: Record<string, string>;
  /** Git state per folder path; folders without an entry are not repositories. */
  git?: Record<string, GitFixture>;
}

/** One branch of a repository, as `ReactoryGitBranch` reports it. */
export interface BranchFixture {
  name: string;
  isRemote?: boolean;
  remote?: string | null;
  head?: string;
}

export interface BranchesFixture {
  /** The branch HEAD is on, or null when HEAD is detached. */
  current?: string | null;
  local: BranchFixture[];
  remote: BranchFixture[];
}

export interface DiskEntry {
  path: string;
  isFolder: boolean;
}

/**
 * A tiny fake of the workspace/file GraphQL surface: one disk (folders and
 * files that exist), one map of `.code-workspace` files, and the calls it saw.
 */
export class FakeWorkspaceServer {
  disk: DiskEntry[] = [];
  workspaces: Record<string, WorkspaceFixture> = {};
  defaultRoot = '/suggested/workspaces';
  /**
   * A workspace the server refuses to read (WORKSPACE_NOT_FOUND etc.) — the
   * stale-localStorage case. Keyed by workspace path.
   */
  readFailures: Record<string, { code: string; message: string }> = {};
  /**
   * A mutation the server refuses, keyed by operation name. Used to test the
   * ReactoryWorkspaceError arm of the result union without inventing a scenario
   * per operation.
   */
  mutationFailures: Record<string, { code: string; message: string }> = {};
  /**
   * A transport failure: the request throws instead of answering, the way an
   * unreachable server, a gateway timeout or an aborted fetch does. Keyed by
   * operation name; the value is the error's message.
   */
  throwsOn: Record<string, string> = {};
  mutations: { operation: string; variables: any }[] = [];
  queries: { operation: string; variables: any }[] = [];
  /** Nested repositories (Q1): git state keyed by path, as WP-04 answers it. */
  repoGit: Record<string, GitFixture> = {};
  /** Branch lists keyed by folder path, as `ReactoryWorkspaceGitBranches` answers them. */
  branches: Record<string, BranchesFixture> = {};

  /** Register a repository at a path — a nested one, or one a workspace lists. */
  addRepo(path: string, git: GitFixture = {}) {
    this.repoGit[path] = { ...git };
    return this;
  }

  /** The git state behind a path, wherever it was registered. */
  gitAt(path: string): GitFixture | undefined {
    if (this.repoGit[path]) return this.repoGit[path];
    for (const fixture of Object.values(this.workspaces)) {
      if (fixture.git?.[path]) return fixture.git[path];
    }
    return undefined;
  }

  /** Write git state back where the path already lives. */
  patchGit(path: string, next: GitFixture) {
    if (this.repoGit[path]) {
      this.repoGit[path] = next;
      return;
    }
    for (const fixture of Object.values(this.workspaces)) {
      if (fixture.git?.[path]) {
        fixture.git[path] = next;
        return;
      }
    }
    this.repoGit[path] = next;
  }

  /** `ReactoryWorkspaceGitInfo` for a path, or null when it is not a repository. */
  gitInfoOf(path: string) {
    const git = this.gitAt(path);
    if (!git) return null;
    return {
      __typename: 'ReactoryWorkspaceGitInfo',
      repositoryRoot: path,
      isGitRepo: true,
      branch: git.branch ?? 'main',
      detached: git.detached ?? false,
      ahead: git.ahead ?? 0,
      behind: git.behind ?? 0,
      head: git.head ?? 'abc1234',
      dirty: git.dirty ?? false,
      changedCount: git.changedCount ?? (git.dirty ? 1 : 0),
      sshAllowed: git.sshAllowed ?? null,
      remotes: (git.remotes ?? []).map((remote) => ({
        __typename: 'ReactoryGitRemote',
        name: remote.name,
        webUrl: remote.webUrl ?? null,
        protocol: remote.protocol ?? null,
      })),
    };
  }

  private gitSuccess(folder: string, message: string) {
    return {
      __typename: 'ReactoryGitOperationSuccess',
      ok: true,
      message,
      git: this.gitInfoOf(folder),
    };
  }

  private gitFailure(operation: string, code: string, message: string) {
    return {
      [operation]: { __typename: 'ReactoryWorkspaceError', code, message },
    };
  }

  addFolder(path: string) {
    this.disk.push({ path, isFolder: true });
    return this;
  }

  addFile(path: string) {
    this.disk.push({ path, isFolder: false });
    return this;
  }

  addWorkspace(path: string, fixture: WorkspaceFixture) {
    this.workspaces[path] = fixture;
    this.disk.push({ path, isFolder: false });
    return this;
  }

  /** Does this path exist on disk right now? */
  exists(path: string): boolean {
    return this.disk.some((entry) => entry.path === path);
  }

  isFolder(path: string): boolean {
    return this.disk.some((entry) => entry.path === path && entry.isFolder);
  }

  private childrenOf(path: string) {
    return this.disk.filter((entry) => parentOf(entry.path) === path);
  }

  private workspaceModel(workspacePath: string) {
    const fixture = this.workspaces[workspacePath];
    if (!fixture) {
      return { __typename: 'ReactoryWorkspaceError', code: 'WORKSPACE_NOT_FOUND', message: `No workspace at ${workspacePath}` };
    }

    const folders = fixture.folders.map((folderPath) => {
      const git = fixture.git?.[folderPath];
      return {
        __typename: 'ReactoryWorkspaceFolder',
        name: fixture.names?.[folderPath] ?? basename(folderPath),
        path: folderPath,
        relativePath: basename(folderPath),
        exists: this.isFolder(folderPath),
        git: git ? this.gitInfoOf(folderPath) : null,
      };
    });

    return {
      __typename: 'ReactoryWorkspace',
      id: workspacePath,
      name: basename(workspacePath).replace(/\.code-workspace$/i, ''),
      path: workspacePath,
      folders,
      git: null,
    };
  }

  query(operation: string, variables: any) {
    this.queries.push({ operation, variables });

    if (operation === 'ReactoryWorkspace') {
      const failure = this.readFailures[variables.workspace];
      if (failure) {
        return {
          ReactoryWorkspace: {
            __typename: 'ReactoryWorkspaceError',
            code: failure.code,
            message: failure.message,
          },
        };
      }
      return { ReactoryWorkspace: this.workspaceModel(variables.workspace) };
    }

    if (operation === 'ReactoryWorkspaceDefaultRoot') {
      return {
        ReactoryWorkspaceDefaultRoot: {
          __typename: 'ReactoryWorkspaceDefaultRoot',
          path: this.defaultRoot,
          root: this.defaultRoot,
          source: 'reactor-workspace-root',
          writable: true,
        },
      };
    }

    if (operation === 'ReactoryWorkspaceGitInfo') {
      const info = this.gitInfoOf(variables.path);
      return {
        ReactoryWorkspaceGitInfo: info ?? {
          __typename: 'ReactoryWorkspaceError',
          code: 'NOT_A_GIT_REPO',
          message: `${variables.path} is not a git repository.`,
        },
      };
    }

    if (operation === 'ReactoryWorkspaceGitBranches') {
      const fixture = this.branches[variables.folder];
      if (!fixture) {
        return {
          ReactoryWorkspaceGitBranches: {
            __typename: 'ReactoryWorkspaceError',
            code: 'NOT_A_GIT_REPO',
            message: `${variables.folder} is not a git repository.`,
          },
        };
      }
      const branch = (entry: BranchFixture, isRemote: boolean) => ({
        __typename: 'ReactoryGitBranch',
        name: entry.name,
        isCurrent: !isRemote && entry.name === (fixture.current ?? null),
        isRemote,
        remote: entry.remote ?? null,
        head: entry.head ?? 'abc1234',
        ahead: 0,
        behind: 0,
        lastCommitAt: '2026-12-30T10:00:00.000Z',
      });
      return {
        ReactoryWorkspaceGitBranches: {
          __typename: 'ReactoryGitBranchList',
          current: fixture.current ?? null,
          local: fixture.local.map((entry) => branch(entry, false)),
          remote: fixture.remote.map((entry) => branch(entry, true)),
        },
      };
    }

    if (operation === 'ReactoryUserFiles') {
      const { path, workspace } = variables;

      // The workspace root: the folders the workspace file lists, in order.
      if (workspace && path === '/') {
        const fixture = this.workspaces[workspace];
        return {
          ReactoryUserFiles: {
            path,
            workspace,
            folders: (fixture?.folders ?? []).map((folderPath) => ({
              name: fixture?.names?.[folderPath] ?? basename(folderPath),
              path: folderPath,
            })),
            files: [],
          },
        };
      }

      const children = this.childrenOf(path || '/');
      return {
        ReactoryUserFiles: {
          path,
          workspace: workspace ?? null,
          folders: children
            .filter((entry) => entry.isFolder)
            .map((entry) => ({ name: basename(entry.path), path: entry.path })),
          files: children
            .filter((entry) => !entry.isFolder)
            .map((entry) => ({
              id: entry.path,
              filename: basename(entry.path),
              mimetype: 'text/plain',
              size: 12,
              path: entry.path,
              created: '2026-01-01T00:00:00.000Z',
              link: '',
              alias: basename(entry.path),
            })),
        },
      };
    }

    return {};
  }

  mutate(operation: string, variables: any) {
    this.mutations.push({ operation, variables });

    const failure = this.mutationFailures[operation];
    if (failure) {
      return {
        [operation]: {
          __typename: 'ReactoryWorkspaceError',
          code: failure.code,
          message: failure.message,
        },
      };
    }

    const ok = (workspacePath: string) => ({
      __typename: 'ReactoryWorkspace',
      ...this.workspaceModel(workspacePath),
    });

    switch (operation) {
      case 'ReactoryCreateWorkspace': {
        const location = variables.path || this.defaultRoot;
        const workspacePath = `${location}/${variables.name}.code-workspace`;
        this.workspaces[workspacePath] = {
          folders: ((variables.folders ?? []) as { path: string }[]).map((folder) => folder.path),
        };
        this.disk.push({ path: workspacePath, isFolder: false });
        return { ReactoryCreateWorkspace: ok(workspacePath) };
      }

      case 'ReactoryAddWorkspaceFolder': {
        const fixture = this.workspaces[variables.workspace];
        if (!fixture) {
          return {
            ReactoryAddWorkspaceFolder: {
              __typename: 'ReactoryWorkspaceError',
              code: 'WORKSPACE_NOT_FOUND',
              message: `No workspace at ${variables.workspace}`,
            },
          };
        }
        const folderPath = variables.folder.path;
        // The server refuses a folder the workspace already lists rather than
        // writing a duplicate — the picker relies on that to report it.
        if (fixture.folders.includes(folderPath)) {
          return {
            ReactoryAddWorkspaceFolder: {
              __typename: 'ReactoryWorkspaceError',
              code: 'FOLDER_EXISTS',
              message: 'That folder is already part of this workspace.',
            },
          };
        }
        if (!this.isFolder(folderPath)) {
          return {
            ReactoryAddWorkspaceFolder: {
              __typename: 'ReactoryWorkspaceError',
              code: 'FOLDER_MISSING',
              message: 'That folder is not a folder on disk.',
            },
          };
        }
        fixture.folders = [...fixture.folders, folderPath];
        if (variables.folder.name) {
          fixture.names = { ...(fixture.names ?? {}), [folderPath]: variables.folder.name };
        }
        return { ReactoryAddWorkspaceFolder: ok(variables.workspace) };
      }

      case 'ReactoryRenameWorkspaceFolder': {
        const fixture = this.workspaces[variables.workspace];
        if (!fixture) {
          return {
            ReactoryRenameWorkspaceFolder: {
              __typename: 'ReactoryWorkspaceError',
              code: 'WORKSPACE_NOT_FOUND',
              message: `No workspace at ${variables.workspace}`,
            },
          };
        }
        if (!fixture.folders.includes(variables.folderPath)) {
          return {
            ReactoryRenameWorkspaceFolder: {
              __typename: 'ReactoryWorkspaceError',
              code: 'FOLDER_MISSING',
              message: 'That folder is not part of this workspace.',
            },
          };
        }
        const names = { ...(fixture.names ?? {}) };
        // An empty name clears the alias; the label falls back to the folder's
        // own name. The folder keeps its place in `folders` — a label is not a
        // re-order.
        if (variables.name) names[variables.folderPath] = variables.name;
        else delete names[variables.folderPath];
        fixture.names = names;
        return { ReactoryRenameWorkspaceFolder: ok(variables.workspace) };
      }

      case 'ReactoryRemoveWorkspaceFolder': {
        const fixture = this.workspaces[variables.workspace];
        if (fixture) {
          fixture.folders = fixture.folders.filter((folder) => folder !== variables.folderPath);
        }
        // D5: metadata only — the folder on disk is not touched.
        return { ReactoryRemoveWorkspaceFolder: ok(variables.workspace) };
      }

      case 'ReactoryWorkspaceCreateFolder': {
        this.disk.push({ path: `${variables.path}/${variables.name}`, isFolder: true });
        return { ReactoryWorkspaceCreateFolder: ok(variables.workspace) };
      }

      case 'ReactoryWorkspaceCreateFile': {
        this.disk.push({ path: `${variables.path}/${variables.name}`, isFolder: false });
        return { ReactoryWorkspaceCreateFile: ok(variables.workspace) };
      }

      case 'ReactoryWorkspaceRenameItem': {
        const from = variables.path;
        const to = `${parentOf(from)}/${variables.name}`;
        this.disk = this.disk.map((entry) =>
          entry.path === from ? { ...entry, path: to } : entry,
        );
        return { ReactoryWorkspaceRenameItem: ok(variables.workspace) };
      }

      case 'ReactoryWorkspaceDeleteItem': {
        const target = variables.path;
        // D5: a folder the workspace lists is refused by the server — removing
        // it from the workspace is metadata only, and deleting it on disk is
        // not this mutation. Mirroring that here means a client that tried to
        // route "remove from workspace" through item CRUD would fail loudly.
        const listedFolders = Object.values(this.workspaces).flatMap((fixture) => fixture.folders);
        if (listedFolders.includes(target)) {
          return {
            ReactoryWorkspaceDeleteItem: {
              __typename: 'ReactoryWorkspaceError',
              code: 'INVALID_PATH',
              message: 'A workspace folder cannot be deleted through item CRUD.',
            },
          };
        }
        const nested = this.disk.filter((entry) => entry.path.startsWith(`${target}/`));
        if (nested.length > 0 && variables.recursive !== true) {
          return {
            ReactoryWorkspaceDeleteItem: {
              __typename: 'ReactoryWorkspaceError',
              code: 'DIRECTORY_NOT_EMPTY',
              message: 'That folder is not empty.',
            },
          };
        }
        this.disk = this.disk.filter(
          (entry) => entry.path !== target && !entry.path.startsWith(`${target}/`),
        );
        return { ReactoryWorkspaceDeleteItem: ok(variables.workspace) };
      }

      // --- WP-07 git mutations: the repository changes as the operation says ---
      case 'ReactoryWorkspaceGitPull': {
        const folder = variables.folder;
        const git = this.gitAt(folder);
        if (!git) return this.gitFailure(operation, 'NOT_A_GIT_REPO', 'Not a git repository.');
        this.patchGit(folder, { ...git, behind: 0 });
        return { [operation]: this.gitSuccess(folder, 'Pulled from the remote.') };
      }

      case 'ReactoryWorkspaceGitPush': {
        const folder = variables.folder;
        const git = this.gitAt(folder);
        if (!git) return this.gitFailure(operation, 'NOT_A_GIT_REPO', 'Not a git repository.');
        this.patchGit(folder, { ...git, ahead: 0, dirty: git.dirty ?? false });
        return { [operation]: this.gitSuccess(folder, 'Pushed to the remote.') };
      }

      case 'ReactoryWorkspaceGitCreateBranch': {
        const folder = variables.folder;
        const git = this.gitAt(folder);
        if (!git) return this.gitFailure(operation, 'NOT_A_GIT_REPO', 'Not a git repository.');
        const list: BranchesFixture =
          this.branches[folder] ?? { current: git.branch ?? 'main', local: [], remote: [] };
        if (list.local.some((entry) => entry.name === variables.name)) {
          return this.gitFailure(operation, 'BRANCH_EXISTS', 'That branch already exists.');
        }
        list.local = [...list.local, { name: variables.name }];
        if (variables.checkout) {
          list.current = variables.name;
          this.patchGit(folder, { ...git, branch: variables.name });
        }
        this.branches[folder] = list;
        return { [operation]: this.gitSuccess(folder, `Created ${variables.name}.`) };
      }

      case 'ReactoryWorkspaceGitCheckout': {
        const folder = variables.folder;
        const git = this.gitAt(folder);
        const list = this.branches[folder];
        if (!git || !list) return this.gitFailure(operation, 'NOT_A_GIT_REPO', 'Not a git repository.');
        if (!list.local.some((entry) => entry.name === variables.name)) {
          return this.gitFailure(operation, 'BRANCH_NOT_FOUND', 'No such branch.');
        }
        list.current = variables.name;
        this.patchGit(folder, { ...git, branch: variables.name });
        return { [operation]: this.gitSuccess(folder, `Switched to ${variables.name}.`) };
      }

      case 'ReactoryWorkspaceGitDeleteBranch': {
        const folder = variables.folder;
        const list = this.branches[folder];
        if (!list) return this.gitFailure(operation, 'NOT_A_GIT_REPO', 'Not a git repository.');
        if (variables.deleteRemote === true) {
          const remote = String(variables.remote ?? '');
          const found = list.remote.some(
            (entry) => entry.name === variables.name && (entry.remote ?? '') === remote,
          );
          if (!found) {
            return this.gitFailure(operation, 'BRANCH_NOT_FOUND', 'No such remote branch.');
          }
          list.remote = list.remote.filter(
            (entry) => !(entry.name === variables.name && (entry.remote ?? '') === remote),
          );
        }
        if (list.local.some((entry) => entry.name === variables.name)) {
          if (!variables.deleteRemote && list.current === variables.name) {
            return this.gitFailure(operation, 'BRANCH_CHECKED_OUT', 'That branch is checked out.');
          }
          list.local = list.local.filter((entry) => entry.name !== variables.name);
        }
        return { [operation]: this.gitSuccess(folder, `Deleted ${variables.name}.`) };
      }

      default:
        return {};
    }
  }
}

export const makeReactory = (server: FakeWorkspaceServer) =>
  Object.assign(createMockReactorySDK(), {
    getComponents: () => ({ Material }),
    graphqlQuery: jest.fn(async (document: any, variables: any) => {
      const operation = operationName(document);
      const thrown = server.throwsOn[operation];
      if (thrown) throw new Error(thrown);
      return { data: server.query(operation, variables) };
    }),
    graphqlMutation: jest.fn(async (document: any, variables: any) => {
      const operation = operationName(document);
      const thrown = server.throwsOn[operation];
      if (thrown) throw new Error(thrown);
      return { data: server.mutate(operation, variables) };
    }),
  }) as unknown as Reactory.Client.ReactorySDK & {
    graphqlQuery: jest.Mock;
    graphqlMutation: jest.Mock;
  };

export const mutationsOf = (reactory: { graphqlMutation: jest.Mock }, operation: string) =>
  reactory.graphqlMutation.mock.calls
    .filter(([document]: any[]) => operationName(document) === operation)
    .map(([, variables]: any[]) => variables);
