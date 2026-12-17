/**
 * The page definition the server stores. It mirrors
 * `reactory-core/types/Artifact.ts` in the server, which also validates it.
 */

export type ArtifactSurface = 'none' | 'paper' | 'outlined' | 'card';

export interface ArtifactCondition {
  path: string;
  exists?: boolean;
  equals?: unknown;
  notEquals?: unknown;
  in?: unknown[];
}

export interface ArtifactPanel {
  id: string;
  title: string;
  icon?: string;
  blocks: ArtifactBlock[];
}

export interface ArtifactBlock {
  id: string;
  type: 'content' | 'form' | 'component' | 'section' | 'tabs' | 'accordion';
  title?: string;
  description?: string;
  size?: Partial<Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', number>>;
  surface?: ArtifactSurface;
  when?: ArtifactCondition;
  roles?: string[];
  slug?: string;
  content?: string;
  format?: 'markdown' | 'text';
  formId?: string;
  mode?: string;
  formData?: unknown;
  uiSchemaKey?: string;
  bindTo?: string;
  bindOn?: 'change' | 'submit';
  componentFqn?: string;
  props?: Record<string, unknown>;
  blocks?: ArtifactBlock[];
  panels?: ArtifactPanel[];
}

export interface ArtifactDataSource {
  id: string;
  query: string;
  variables?: Record<string, unknown>;
  resultPath?: string;
  requires?: string[];
  refreshSeconds?: number;
  refreshOn?: string[];
  roles?: string[];
}

export interface ArtifactDefinition {
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  spacing?: number;
  hideHeader?: boolean;
  data?: Record<string, unknown>;
  dataSources?: ArtifactDataSource[];
  blocks: ArtifactBlock[];
}

export interface Artifact {
  id: string;
  slug: string;
  title: string;
  description?: string;
  icon?: string;
  tags?: string[];
  roles?: string[];
  status: 'draft' | 'published';
  version: number;
  publishedVersion?: number;
  publishedAt?: string;
  hasUnpublishedChanges: boolean;
  preview: boolean;
  definition: ArtifactDefinition;
  route?: { key: string; path: string; title?: string } | null;
  url: string;
  canEdit: boolean;
  canPublish: boolean;
  updatedAt?: string;
}

export interface ArtifactIssue {
  path: string;
  message: string;
}

export interface ArtifactResult {
  success: boolean;
  message: string;
  artifact?: Artifact;
  errors: ArtifactIssue[];
  warnings: ArtifactIssue[];
}

/** What `${...}` paths in a definition can reach. */
export interface ArtifactScope {
  data: Record<string, unknown>;
  params: Record<string, string | undefined>;
  query: Record<string, string>;
  user: { id?: string; firstName?: string; lastName?: string; email?: string };
  artifact: { slug: string; title: string; version: number };
}

/**
 * idle: the values it requires are not there yet.
 */
export type DataSourceStatus = 'idle' | 'loading' | 'ready' | 'error';
