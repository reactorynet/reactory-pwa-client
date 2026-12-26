import React from 'react';
import { ApolloClient, ApolloProvider, InMemoryCache } from '@apollo/client';
import { SchemaLink } from '@apollo/client/link/schema';
import { buildSchema } from 'graphql';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ThinkingControls, { GET_THINKING, ThinkingPreference } from '../ThinkingControls';
import type { ProviderModel } from '../../hooks/useProviders';

// Wire contract from PR126 ReactorProviders.graphql. Real GraphQL execution and
// the controls' explicit errorPolicy reject partial data when a resolver throws.
// No useApolloClient/query mocks: this exercises the error envelope, not just UI success fixtures.
const schema = buildSchema(`
  input ReactorThinkingPreferenceInput { enabled: Boolean effort: String budgetTokens: Int automatic: Boolean }
  type ReactorThinkingPreference { enabled: Boolean effort: String budgetTokens: Int automatic: Boolean }
  type ReactorThinkingSources { enabled: String effort: String budgetTokens: String automatic: String }
  type ReactorEffectiveThinking {
    enabled: Boolean effort: String budgetTokens: Int automatic: Boolean
    source: String! sources: ReactorThinkingSources explanation: String
  }
  type Query {
    ReactorThinkingPreference(chatSessionId: String!, providerId: String!, modelId: String!): ReactorThinkingPreference
    ReactorEffectiveThinking(chatSessionId: String!, providerId: String!, modelId: String!): ReactorEffectiveThinking
  }
  type Mutation {
    ReactorSetThinkingPreference(chatSessionId: String!, providerId: String!, modelId: String!, preference: ReactorThinkingPreferenceInput!): Boolean!
  }
`);
const model = { id: 'm', name: 'Model', thinking: { supported: true, canDisable: true, control: 'levels', levels: ['low', 'high'] } } as ProviderModel;
const variables = { chatSessionId: 's', providerId: 'p', modelId: 'm' };
const savedConflict = 'Saved thinking settings are no longer supported for this model. Reset thinking settings.';

function fixture(options: { degraded?: boolean; denied?: string } = {}) {
  let saved: ThinkingPreference = { effort: 'medium' };
  const effective = jest.fn(() => {
    if (options.denied) throw new Error(options.denied);
    if (saved.effort === 'medium' && !options.degraded) throw new Error('effort is not an allowed level');
    return { enabled: true, effort: 'high', source: 'model', sources: { effort: 'model' },
      explanation: saved.effort === 'medium' ? savedConflict : undefined };
  });
  const reset = jest.fn(({ preference }) => {
    if (options.denied) throw new Error(options.denied);
    saved = preference;
    return true;
  });
  const client = new ApolloClient({ cache: new InMemoryCache(), defaultOptions: { query: { errorPolicy: 'all' }, mutate: { errorPolicy: 'all' } }, link: new SchemaLink({ schema, rootValue: {
    ReactorThinkingPreference: () => saved,
    ReactorEffectiveThinking: effective,
    ReactorSetThinkingPreference: reset,
  } }) });
  return { client, reset, effective };
}

test('real resolver rejection is an Apollo GraphQL error, then Reset deletes the exact pair and refreshes', async () => {
  const { client, reset, effective } = fixture();
  await expect(client.query({ query: GET_THINKING, variables, fetchPolicy: 'network-only', errorPolicy: 'none' })).rejects.toMatchObject({
    graphQLErrors: [expect.objectContaining({ message: 'effort is not an allowed level', path: ['ReactorEffectiveThinking'] })],
  });
  render(<ApolloProvider client={client}><ThinkingControls model={model} providerId="p" sessionId="s" /></ApolloProvider>);
  expect(await screen.findByText(savedConflict)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Effort' })).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
  expect(reset).toHaveBeenCalledTimes(1);
  expect(reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
  expect(effective).toHaveBeenCalledTimes(3);
  expect(screen.getByText('Effort: high — model')).toBeInTheDocument();
  expect(screen.queryByText(savedConflict)).toBeNull();
  client.stop();
});

test.each(['Conversation not found', 'Thinking configuration: provider/model unavailable'])('authorization/registry GraphQL errors stay failures: %s', async denied => {
  const { client, reset } = fixture({ denied });
  render(<ApolloProvider client={client}><ThinkingControls model={model} providerId="p" sessionId="s" /></ApolloProvider>);
  expect(await screen.findByRole('alert')).toHaveTextContent(denied);
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  await waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled());
  expect(screen.getByRole('alert')).toHaveTextContent(denied);
  expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
  expect(screen.queryByText(/Effective thinking —/)).toBeNull();
  client.stop();
});

test('PR126 degradation preserves the effective shape, shows defaults plus reset explanation, then resets', async () => {
  const { client, reset } = fixture({ degraded: true });
  render(<ApolloProvider client={client}><ThinkingControls model={model} providerId="p" sessionId="s" /></ApolloProvider>);
  expect(await screen.findByText(savedConflict)).toBeInTheDocument();
  expect(screen.getByText('Effort: high — model')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
  expect(reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
  expect(screen.queryByText(savedConflict)).toBeNull();
  client.stop();
});
