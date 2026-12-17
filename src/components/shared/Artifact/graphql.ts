const ARTIFACT_FIELDS = `
  id
  slug
  title
  description
  icon
  tags
  roles
  status
  version
  publishedVersion
  publishedAt
  hasUnpublishedChanges
  preview
  definition
  route { key path title }
  url
  canEdit
  canPublish
  updatedAt
`;

const RESULT_FIELDS = `
  success
  message
  errors { path message }
  warnings { path message }
`;

export const ARTIFACT_QUERY = `
  query ReactoryArtifact($slug: String!, $preview: Boolean) {
    ReactoryArtifact(slug: $slug, preview: $preview) { ${ARTIFACT_FIELDS} }
  }
`;

/** The gallery needs no definitions, and those can be large. */
export const ARTIFACTS_QUERY = `
  query ReactoryArtifacts($search: String, $status: String, $paging: PagingRequest) {
    ReactoryArtifacts(search: $search, status: $status, paging: $paging) {
      paging { page pageSize total hasNext }
      artifacts { ${ARTIFACT_FIELDS.replace('  definition\n', '')} }
    }
  }
`;

export const PUBLISH_ARTIFACT_MUTATION = `
  mutation ReactoryArtifactPublish($slug: String!) {
    ReactoryArtifactPublish(slug: $slug) { ${RESULT_FIELDS} }
  }
`;

export const UNPUBLISH_ARTIFACT_MUTATION = `
  mutation ReactoryArtifactUnpublish($slug: String!) {
    ReactoryArtifactUnpublish(slug: $slug) { ${RESULT_FIELDS} }
  }
`;

export const DELETE_ARTIFACT_MUTATION = `
  mutation ReactoryArtifactDelete($slug: String!) {
    ReactoryArtifactDelete(slug: $slug) { ${RESULT_FIELDS} }
  }
`;
