import { ArtifactStat } from './components/ArtifactStat';
import { ArtifactTable } from './components/ArtifactTable';
import { ReactoryArtifact } from './ReactoryArtifact';
import { ReactoryArtifactGallery } from './ReactoryArtifactGallery';

export { ArtifactStat, ArtifactTable, ReactoryArtifact, ReactoryArtifactGallery };
export * from './types';

/** Registration entries for the client component registry. */
export const ArtifactComponentDefinitions = [
  {
    nameSpace: 'core',
    name: 'ReactoryArtifact',
    version: '1.0.0',
    component: ReactoryArtifact,
    description: 'Shows an artifact: a page assembled from managed content, forms and registered components.',
    tags: ['artifact', 'page', 'layout'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryArtifactGallery',
    version: '1.0.0',
    component: ReactoryArtifactGallery,
    description: 'Lists the artifacts that the signed-in user may open.',
    tags: ['artifact', 'page', 'list'],
  },
  {
    nameSpace: 'core',
    name: 'ArtifactTable',
    version: '1.0.0',
    component: ArtifactTable,
    description: 'A sortable, paged table of rows passed as a prop.',
    tags: ['artifact', 'table', 'data'],
  },
  {
    nameSpace: 'core',
    name: 'ArtifactStat',
    version: '1.0.0',
    component: ArtifactStat,
    description: 'One headline number with an optional change and caption.',
    tags: ['artifact', 'stat', 'kpi', 'data'],
  },
];
