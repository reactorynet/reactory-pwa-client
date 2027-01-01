import * as fs from 'fs';
import * as path from 'path';

import {
  InstanceNode,
  PackageNode,
  PackageSequence,
  ProgrammeHeader,
  ProgrammeList,
  StateChip,
  WorkflowProgrammeExplorer,
  WorkflowProgrammeExplorerComponentDefinition,
  WORKFLOW_INSTANCE_INSPECTOR_FQN,
} from '../index';

/**
 * Guards for core.WorkflowProgrammeExplorer@1.0.0 and its shared registration.
 *
 * The registration is a data object, so it is asserted without rendering - the
 * rendering is covered by WorkflowProgrammeExplorer.test.tsx. The index files
 * are checked as text: importing them would drag the whole client component
 * graph into this unit test.
 */
describe('core.WorkflowProgrammeExplorer@1.0.0 registration', () => {
  /** src/components - the registry file lives here. */
  const componentsDir = path.resolve(__dirname, '../../..');
  /** src/components/shared - the shared index and its catalogue. */
  const sharedDir = path.resolve(__dirname, '../..');
  /** src/components/shared/WorkflowDesigner/WorkflowCommander. */
  const commanderDir = path.resolve(__dirname, '../../WorkflowDesigner/WorkflowCommander');

  it('exposes the agreed FQN and the shared component', () => {
    expect(WorkflowProgrammeExplorerComponentDefinition.nameSpace).toBe('core');
    expect(WorkflowProgrammeExplorerComponentDefinition.name).toBe('WorkflowProgrammeExplorer');
    expect(WorkflowProgrammeExplorerComponentDefinition.version).toBe('1.0.0');
    expect(WorkflowProgrammeExplorerComponentDefinition.component).toBe(WorkflowProgrammeExplorer);
  });

  it('is available to the roles the programme resolvers accept', () => {
    // A programme owner is an ordinary user; the administrative roles are the
    // platform's own spelling (`services/reactor/identity.ts`, ADMIN_ROLES).
    expect(WorkflowProgrammeExplorerComponentDefinition.roles).toEqual([
      'USER',
      'ADMIN',
      'SUPERADMIN',
      'DEVELOPER',
    ]);
  });

  it('is wrapped with the API so a consumer only supplies the programme id', () => {
    expect(WorkflowProgrammeExplorerComponentDefinition.wrapWithApi).toBe(true);
  });

  it('mounts the existing read-only pane by FQN rather than a second instance view', () => {
    expect(WORKFLOW_INSTANCE_INSPECTOR_FQN).toBe('core.WorkflowInstanceInspector@1.0.0');
  });

  it('exports the pieces the surface is composed of', () => {
    [ProgrammeList, ProgrammeHeader, PackageSequence, PackageNode, InstanceNode, StateChip].forEach(
      (component) => {
        expect(component).toBeDefined();
        expect(typeof component).toBe('function');
      },
    );
  });

  it('is listed in the client component registry so it registers at bootstrap', () => {
    const registrySource = fs.readFileSync(path.resolve(componentsDir, 'index.tsx'), 'utf8');

    expect(registrySource).toContain(
      "import { WorkflowProgrammeExplorerComponentDefinition } from './shared/WorkflowProgramme';",
    );
    expect(registrySource).toMatch(/^ {2}WorkflowProgrammeExplorerComponentDefinition,$/m);
  });

  it('is catalogued in COMPONENT_INDEX.yaml', () => {
    const indexSource = fs.readFileSync(path.resolve(sharedDir, 'COMPONENT_INDEX.yaml'), 'utf8');

    expect(indexSource).toContain('name: "WorkflowProgrammeExplorer"');
    expect(indexSource).toContain('path: "./WorkflowProgramme/"');
    expect(indexSource).toContain('registration: "core.WorkflowProgrammeExplorer@1.0.0"');
    expect(indexSource).toContain(
      'exports: ["WorkflowProgrammeExplorer", "ProgrammeList", "ProgrammeHeader", "PackageSequence", "PackageNode", "InstanceNode", "StateChip"]',
    );
  });

  it('is exported from components/shared/index.tsx', () => {
    const sharedIndex = fs.readFileSync(path.resolve(sharedDir, 'index.tsx'), 'utf8');

    expect(sharedIndex).toContain("from './WorkflowProgramme'");
    expect(sharedIndex).toMatch(/export const WorkflowProgrammeExplorer\b/);
  });

  it('can be opened from the WorkflowCommander beside the designer', () => {
    const commanderSource = fs.readFileSync(
      path.resolve(commanderDir, 'WorkflowCommander.tsx'),
      'utf8',
    );

    // A "Programmes" action ...
    expect(commanderSource).toContain("id: 'programmes'");
    expect(commanderSource).toContain("label: 'Programmes'");
    expect(commanderSource).toContain("setActivePanel('programmes')");
    // ... that opens a dialog mounting the explorer itself (not a copy of it).
    expect(commanderSource).toMatch(/activePanel === 'programmes'/);
    expect(commanderSource).toMatch(/<WorkflowProgrammeExplorer\b/);
    expect(commanderSource).toContain("from '../../WorkflowProgramme/WorkflowProgrammeExplorer'");
  });

  it('keeps the explorer free of a designer import: the pane is resolved at run time', () => {
    const source = fs.readFileSync(path.resolve(__dirname, '../WorkflowProgrammeExplorer.tsx'), 'utf8');

    // Importing the designer here would drag the whole canvas into the bundle of
    // every host, and would couple the two registration graphs.
    expect(source).not.toMatch(/from '[^']*WorkflowDesigner[^']*'/);
    expect(source).not.toMatch(/from '[^']*WorkflowInstanceInspector[^']*'/);
  });
});
