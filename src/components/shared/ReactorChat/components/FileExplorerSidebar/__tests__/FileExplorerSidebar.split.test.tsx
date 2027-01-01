import fs from 'fs';
import path from 'path';
import * as barrel from '../index';
import * as mutations from '../graphql/workspaceMutations';

jest.mock('../../../hooks/useDesktopEnvironment', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false }),
}));

jest.mock('@reactory/client-core/components/shared/File', () => ({
  __esModule: true,
  default: () => null,
}));

/**
 * AC 6 — the monolith is split into the modules the work package names.
 *
 * Two kinds of assertion live here:
 *   1. the modules exist and load, and the barrel exposes them — the layout is
 *      the deliverable, so it is checked as a layout;
 *   2. the policy guards the spec asks for by name: the legacy home-folder
 *      mutations are not wired (D5) and there is no discovery / recent query
 *      (Q2).
 *
 * What the explorer *does* is asserted by the behaviour suites
 * (`FileExplorerSidebar.order.test.tsx`, `FileExplorerSidebar.workspace.test.tsx`)
 * — this file deliberately does not police source text or file sizes.
 */

const dir = path.resolve(__dirname, '..');

const EXPECTED_MODULES = [
  'FileExplorerSidebar.tsx',
  'index.ts',
  'graphql/workspaceQueries.ts',
  'graphql/workspaceMutations.ts',
  'hooks/useWorkspace.ts',
  'hooks/useWorkspaceTree.ts',
  'parts/WorkspaceHeader.tsx',
  'parts/WorkspaceTree.tsx',
  'parts/CreateWorkspaceDialog.tsx',
  'parts/AddFolderDialog.tsx',
  'parts/ItemActions.tsx',
  'parts/RemoveFolderAction.tsx',
];

const read = (relative: string) => fs.readFileSync(path.join(dir, relative), 'utf8');

describe('FileExplorerSidebar — module split (AC 6)', () => {
  it.each(EXPECTED_MODULES)('%s exists', (module) => {
    expect(fs.existsSync(path.join(dir, module))).toBe(true);
  });

  it('exposes the parts through the package barrel', () => {
    expect(typeof barrel.default).toBe('function');
    expect(barrel.WorkspaceHeader).toBeDefined();
    expect(barrel.WorkspaceTree).toBeDefined();
    expect(barrel.CreateWorkspaceDialog).toBeDefined();
    expect(barrel.AddFolderDialog).toBeDefined();
    expect(barrel.ItemActions).toBeDefined();
    expect(barrel.RemoveFolderAction).toBeDefined();
    expect(typeof barrel.useWorkspace).toBe('function');
    expect(typeof barrel.useWorkspaceTree).toBe('function');
    expect(typeof barrel.summarizeWorkspaceGit).toBe('function');
  });

  it('exposes one runner per workspace mutation', () => {
    [
      'createWorkspace',
      'addWorkspaceFolder',
      'removeWorkspaceFolder',
      'createWorkspaceFolder',
      'createWorkspaceFile',
      'renameWorkspaceItem',
      'deleteWorkspaceItem',
    ].forEach((name) => expect(typeof (mutations as any)[name]).toBe('function'));
  });

  it('does not wire the legacy home-folder folder mutations (D5)', () => {
    // A policy, not behaviour: removing a folder from a workspace is metadata
    // only, and the legacy ReactoryCreateFolder / ReactoryDeleteFolder stubs are
    // admin/home-path code that must not be reached from this surface.
    const source = read('graphql/workspaceMutations.ts');
    expect(source).toContain('ReactoryWorkspaceDeleteItem');
    expect(source).not.toMatch(/mutation\s+ReactoryCreateFolder\b/);
    expect(source).not.toMatch(/mutation\s+ReactoryDeleteFolder\b/);
  });

  it('has no workspace discovery or recent-workspaces query (Q2)', () => {
    const queries = read('graphql/workspaceQueries.ts');
    // Q2: no discovery query, no "recent workspaces" query — only the one
    // suggested save location a new workspace starts from.
    expect(queries).toMatch(/query\s+ReactoryWorkspaceDefaultRoot/);
    expect(queries).not.toMatch(/query\s+ReactoryWorkspaces\b/);
    expect(queries).not.toMatch(/ReactoryWorkspaceRecent/);
  });
});
