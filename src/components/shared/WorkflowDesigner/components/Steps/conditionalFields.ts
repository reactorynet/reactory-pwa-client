type Schema = Record<string, unknown>;

export interface FieldBranch {
  /** The values of the controlling field that show these fields. */
  values: string[];
  properties?: Record<string, unknown>;
  /** Fields that depend on another field of this branch in turn. */
  dependencies?: Record<string, unknown>;
}

/**
 * A JSON Schema dependency that shows each group of fields only for the
 * values of `field` that use them. Every value needs a branch, even one that
 * adds no fields: when no branch matches, the form ignores the dependency and
 * shows none of them.
 *
 * The form refuses a ui:order that names a field the current value hides, so
 * a step's ui:order lists only the fields it always shows, then '*'; the
 * fields a branch adds follow in the order the branch lists them.
 */
export const fieldsByValue = (field: string, branches: FieldBranch[]): Record<string, unknown> => ({
  [field]: {
    oneOf: branches.map(({ values, properties = {}, dependencies }) => ({
      properties: { [field]: { enum: values }, ...properties },
      ...(dependencies ? { dependencies } : {}),
    })),
  },
});

const isSchema = (value: unknown): value is Schema =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Every field a step form can show, including those a dependency adds for
 * some values only, so a config key is not mistaken for one the form lacks.
 */
export const schemaFieldKeys = (schema: unknown): string[] => {
  const keys = new Set<string>();
  const visit = (node: unknown) => {
    if (!isSchema(node)) return;
    if (isSchema(node.properties)) Object.keys(node.properties).forEach((key) => keys.add(key));
    if (isSchema(node.dependencies)) {
      Object.values(node.dependencies).forEach((dependency) => {
        if (!isSchema(dependency)) return;
        visit(dependency);
        if (Array.isArray(dependency.oneOf)) dependency.oneOf.forEach(visit);
      });
    }
  };
  visit(schema);
  return [...keys];
};
