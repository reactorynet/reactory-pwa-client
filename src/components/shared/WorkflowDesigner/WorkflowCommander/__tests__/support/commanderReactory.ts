/**
 * A stand-in for the Reactory client API that answers GraphQL operations by
 * name, the way the server would answer them under its access rules.
 */
import { DocumentNode, OperationDefinitionNode, parse } from 'graphql';

export type OperationAnswer = Record<string, any> | ((variables: any) => Record<string, any>);

export const operationName = (document: DocumentNode | string): string => {
  const doc = typeof document === 'string' ? parse(document) : document;
  const operation = doc.definitions.find((definition) => definition.kind === 'OperationDefinition') as OperationDefinitionNode | undefined;
  return operation?.name?.value ?? '';
};

/** A result the server sends when it refuses: the field is null and errors say why. */
export const refused = (field: string, message: string) => ({
  data: { [field]: null },
  errors: [{ message, path: [field] }],
});

export const answered = (field: string, value: any) => ({ data: { [field]: value } });

export interface CommanderReactory {
  graphqlQuery: jest.Mock;
  graphqlMutation: jest.Mock;
  hasRole: jest.Mock;
  createNotification: jest.Mock;
  getComponent: jest.Mock;
  formSchemas: any[];
  on: jest.Mock;
  off: jest.Mock;
  log: jest.Mock;
  /** Operation names in the order they were sent. */
  sent: () => string[];
  /** The variables of the last call of an operation. */
  variablesOf: (name: string) => any;
}

/**
 * @param roles the roles the signed-in user holds in the current client
 * @param answers results keyed by operation name; an unknown operation answers an empty object
 */
export const commanderReactory = (roles: string[], answers: Record<string, OperationAnswer> = {}): CommanderReactory => {
  const calls: Array<{ name: string; variables: any }> = [];
  const respond = async (document: any, variables: any) => {
    const name = operationName(document);
    calls.push({ name, variables });
    const answer = answers[name];
    if (typeof answer === 'function') return answer(variables);
    return answer ?? { data: {} };
  };
  return {
    graphqlQuery: jest.fn(respond),
    graphqlMutation: jest.fn(respond),
    hasRole: jest.fn((wanted: string[]) => wanted.some((role) => roles.includes(role))),
    createNotification: jest.fn(),
    getComponent: jest.fn(() => null),
    formSchemas: [],
    on: jest.fn(),
    off: jest.fn(),
    log: jest.fn(),
    sent: () => calls.map((call) => call.name),
    variablesOf: (name: string) => [...calls].reverse().find((call) => call.name === name)?.variables,
  };
};

export const NO_WORKFLOW_ROLE = ['USER'];
export const OPERATOR = ['USER', 'WORKFLOW_OPERATOR'];
export const ADMINISTRATOR = ['USER', 'ADMIN', 'WORKFLOW_ADMIN'];
