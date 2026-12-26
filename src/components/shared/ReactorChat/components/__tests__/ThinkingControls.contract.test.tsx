import React from 'react';
import { ApolloClient, ApolloProvider, InMemoryCache } from '@apollo/client';
import { SchemaLink } from '@apollo/client/link/schema';
import { buildSchema } from 'graphql';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

/** In-memory persistence boundary; all requests still execute through real GraphQL/Apollo. */
function recoveryFixture(preference: ThinkingPreference = { effort: 'medium' }) {
  const pairKey = ({ chatSessionId, providerId, modelId }: typeof variables) => JSON.stringify([chatSessionId, providerId, modelId]);
  const saved = new Map([[pairKey(variables), preference]]);
  const controls: { readError?: string; mutationError?: string; beforeRead?: () => Promise<void>; beforeReset?: () => Promise<void> } = {};
  const readPreference = jest.fn((args: typeof variables) => saved.get(pairKey(args)) ?? {});
  const effective = jest.fn(async (args: typeof variables) => {
    if (controls.readError) throw new Error(controls.readError);
    const stale = Object.keys(saved.get(pairKey(args)) ?? {}).length > 0;
    const result = { enabled: false, source: 'provider', sources: { enabled: 'provider' },
      explanation: stale ? savedConflict : `Authoritative reset preview: ${args.chatSessionId}/${args.providerId}/${args.modelId}` };
    await controls.beforeRead?.();
    return result;
  });
  const reset = jest.fn(async (args: typeof variables & { preference: ThinkingPreference }) => {
    await controls.beforeReset?.();
    if (controls.mutationError) throw new Error(controls.mutationError);
    saved.set(pairKey(args), args.preference);
    return true;
  });
  const client = new ApolloClient({ cache: new InMemoryCache(),
    // The UI must explicitly reject partial GraphQL errors, regardless of app defaults.
    defaultOptions: { query: { errorPolicy: 'all' }, mutate: { errorPolicy: 'all' } },
    link: new SchemaLink({ schema, rootValue: {
      ReactorThinkingPreference: readPreference, ReactorEffectiveThinking: effective, ReactorSetThinkingPreference: reset,
    } }),
  });
  return { client, reset, effective, readPreference, controls, saved, pairKey };
}

const recoveryModels: [string, ProviderModel][] = [
  ['absent metadata', { ...model, thinking: undefined }],
  // Leave old input metadata behind to prove supported:false overrides it.
  ['supported:false', { ...model, thinking: { ...model.thinking, supported: false } }],
];
const expectResetOnly = () => {
  expect(screen.queryByRole('button', { name: /Apply/ })).toBeNull();
  expect(screen.queryByRole('button', { name: /Create conversation/ })).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByRole('spinbutton')).toBeNull();
};
const resetReady = () => waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled());

describe.each(recoveryModels)('removed-support recovery: %s', (_name, recoveryModel) => {
  test.each<ThinkingPreference>([{ effort: 'medium' }, { budgetTokens: 2048 }])('resets stale %j only for the exact pair and refreshes authoritative state', async preference => {
    const f = recoveryFixture(preference);
    const otherPair = { ...variables, modelId: 'other' };
    f.saved.set(f.pairKey(otherPair), { effort: 'low' });
    render(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" /></ApolloProvider>);
    expect(await screen.findByText(savedConflict)).toBeInTheDocument();
    expectResetOnly();
    expect(f.reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
    expect(f.reset).toHaveBeenCalledTimes(1);
    expect(f.reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
    expect(f.saved.get(f.pairKey(variables))).toEqual({});
    expect(f.saved.get(f.pairKey(otherPair))).toEqual({ effort: 'low' });
    expect(f.readPreference).toHaveBeenCalledTimes(2);
    expect(f.effective).toHaveBeenCalledTimes(2);
    expect(f.effective.mock.calls.map(([args]) => args)).toEqual([variables, variables]);
    expect(screen.getByText('Authoritative reset preview: s/p/m')).toBeInTheDocument();
    expect(screen.getByText('Enabled: No — provider')).toBeInTheDocument();
    expect(screen.queryByText(savedConflict)).toBeNull();
    expectResetOnly();
    f.client.stop();
  });

  test('rejected saved preference still allows only the exact-pair reset', async () => {
    const f = recoveryFixture();
    f.controls.readError = savedConflict;
    render(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" /></ApolloProvider>);
    expect(await screen.findByRole('alert')).toHaveTextContent(savedConflict);
    expectResetOnly();
    f.controls.readError = undefined;
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
    expect(f.reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
    expect(f.effective).toHaveBeenCalledTimes(2);
    f.client.stop();
  });

  test('busy, shared operation exclusion and local double-click guard hold through authoritative refresh', async () => {
    const f = recoveryFixture();
    const mutation = deferred(), refresh = deferred(), release = jest.fn();
    const begin = jest.fn<(() => void) | null, []>(() => null);
    const view = (busy = false) => <ApolloProvider client={f.client}><ThinkingControls model={recoveryModel}
      providerId="p" sessionId="s" busy={busy} beginOperation={begin} /></ApolloProvider>;
    const { rerender } = render(view(true));
    await screen.findByText(savedConflict);
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(begin).not.toHaveBeenCalled();
    expect(f.reset).not.toHaveBeenCalled();
    rerender(view());
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(begin).toHaveBeenCalledTimes(1);
    expect(f.reset).not.toHaveBeenCalled();
    begin.mockReturnValue(release);
    f.controls.beforeReset = () => mutation.promise;
    f.controls.beforeRead = () => refresh.promise;
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    await waitFor(() => expect(f.reset).toHaveBeenCalledTimes(1));
    expect(begin).toHaveBeenCalledTimes(2);
    expect(release).not.toHaveBeenCalled();
    await act(async () => mutation.resolve());
    await waitFor(() => expect(f.effective).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled();
    expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
    expect(screen.queryByText(/Effective thinking —/)).toBeNull();
    expect(release).not.toHaveBeenCalled();
    await act(async () => refresh.resolve());
    expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
    expect(release).toHaveBeenCalledTimes(1);
    expectResetOnly();
    f.client.stop();
  });

  test.each(['initial-read', 'mutation'])('unauthorized %s stays an error and preserves the saved preference', async phase => {
    const f = recoveryFixture();
    const release = jest.fn();
    const denied = 'Conversation not found';
    f.controls.mutationError = denied;
    if (phase === 'initial-read') f.controls.readError = denied;
    render(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" beginOperation={() => release} /></ApolloProvider>);
    await resetReady();
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(denied);
    await resetReady();
    expect(f.reset).toHaveBeenCalledTimes(1);
    expect(f.reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
    expect(f.saved.get(f.pairKey(variables))).toEqual({ effort: 'medium' });
    expect(f.effective).toHaveBeenCalledTimes(1);
    expect(release).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
    expectResetOnly();
    f.client.stop();
  });

  test('failed post-reset refresh clears stale provenance and reloads without another mutation', async () => {
    const f = recoveryFixture();
    render(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" /></ApolloProvider>);
    await resetReady();
    f.controls.readError = 'Conversation not found';
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Conversation not found');
    expect(screen.queryByText(/Effective thinking —/)).toBeNull();
    expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
    expect(f.saved.get(f.pairKey(variables))).toEqual({});
    expectResetOnly();
    f.controls.readError = undefined;
    fireEvent.click(screen.getByRole('button', { name: /Reload thinking/ }));
    expect(await screen.findByText('Authoritative reset preview: s/p/m')).toBeInTheDocument();
    expect(f.reset).toHaveBeenCalledTimes(1);
    expect(f.effective).toHaveBeenCalledTimes(3);
    f.client.stop();
  });

  test.each(['session', 'provider', 'model', 'metadata-loading', 'new-session'])('invalidates an in-flight reset on %s change and releases its operation', async kind => {
    const f = recoveryFixture();
    const mutation = deferred(), release = jest.fn();
    const props = { model: recoveryModel, providerId: 'p', sessionId: 's', beginOperation: () => release };
    const { rerender } = render(<ApolloProvider client={f.client}><ThinkingControls {...props} /></ApolloProvider>);
    await resetReady();
    f.controls.beforeReset = () => mutation.promise;
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    await waitFor(() => expect(f.reset).toHaveBeenCalledTimes(1));
    const changes = kind === 'session' ? { sessionId: 's2' } : kind === 'provider' ? { providerId: 'p2' }
      : kind === 'model' ? { model: { ...recoveryModel, id: 'm2' } }
        : kind === 'metadata-loading' ? { metadataLoading: true } : { sessionId: undefined };
    rerender(<ApolloProvider client={f.client}><ThinkingControls {...props} {...changes} /></ApolloProvider>);
    const changedPair = ['session', 'provider', 'model'].includes(kind);
    if (changedPair) await resetReady();
    await act(async () => mutation.resolve());
    await waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    expect(f.effective).toHaveBeenCalledTimes(changedPair ? 2 : 1);
    expect(f.reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
    expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
    expect(screen.queryByText(savedConflict)).toBeNull();
    if (!changedPair) expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
    expectResetOnly();
    f.client.stop();
  });

  test('removing support from a mounted editor discards its draft and exposes only recovery', async () => {
    const f = recoveryFixture({ effort: 'low' });
    const { rerender } = render(<ApolloProvider client={f.client}><ThinkingControls model={model} providerId="p" sessionId="s" /></ApolloProvider>);
    await resetReady();
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Effort' }));
    fireEvent.click(screen.getByRole('option', { name: 'high' }));
    expect(screen.getByRole('button', { name: /Apply/ })).not.toBeDisabled();
    rerender(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" /></ApolloProvider>);
    await resetReady();
    expectResetOnly();
    expect(f.reset).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
    expect(f.reset.mock.calls[0][0]).toEqual({ ...variables, preference: {} });
    expect(f.effective).toHaveBeenCalledTimes(3);
    f.client.stop();
  });

  test('invalidates a pending post-reset refresh on pair change without leaking success', async () => {
    const f = recoveryFixture();
    const refresh = deferred(), release = jest.fn();
    const props = { model: recoveryModel, providerId: 'p', sessionId: 's', beginOperation: () => release };
    const { rerender } = render(<ApolloProvider client={f.client}><ThinkingControls {...props} /></ApolloProvider>);
    await resetReady();
    f.controls.beforeRead = () => refresh.promise;
    fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
    await waitFor(() => expect(f.effective).toHaveBeenCalledTimes(2));
    f.controls.beforeRead = undefined;
    rerender(<ApolloProvider client={f.client}><ThinkingControls {...props} sessionId="s2" /></ApolloProvider>);
    expect(await screen.findByText('Authoritative reset preview: s2/p/m')).toBeInTheDocument();
    await act(async () => refresh.resolve());
    await waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Saved for this conversation/)).toBeNull();
    expect(screen.queryByText('Authoritative reset preview: s/p/m')).toBeNull();
    expect(screen.getByText('Authoritative reset preview: s2/p/m')).toBeInTheDocument();
    expect(f.effective).toHaveBeenCalledTimes(3);
    f.client.stop();
  });

  test('invalidates a pending read when the pair changes', async () => {
    const f = recoveryFixture();
    const read = deferred();
    f.controls.beforeRead = () => read.promise;
    const { rerender } = render(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p" sessionId="s" /></ApolloProvider>);
    await waitFor(() => expect(f.effective).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled();
    f.controls.beforeRead = undefined;
    rerender(<ApolloProvider client={f.client}><ThinkingControls model={recoveryModel} providerId="p2" sessionId="s" /></ApolloProvider>);
    expect(await screen.findByText('Authoritative reset preview: s/p2/m')).toBeInTheDocument();
    await act(async () => read.resolve());
    expect(screen.queryByText(savedConflict)).toBeNull();
    expect(screen.getByText('Authoritative reset preview: s/p2/m')).toBeInTheDocument();
    expect(f.reset).not.toHaveBeenCalled();
    f.client.stop();
  });

  test.each(['new-session', 'no-provider', 'no-model', 'metadata-loading'])('does not query, create or persist for %s', async kind => {
    const f = recoveryFixture();
    const ensureSession = jest.fn().mockResolvedValue('created');
    const props = { model: recoveryModel, providerId: 'p', sessionId: 's', ensureSession };
    const changes = kind === 'new-session' ? { sessionId: undefined } : kind === 'no-provider' ? { providerId: undefined }
      : kind === 'no-model' ? { model: undefined } : { metadataLoading: true };
    render(<ApolloProvider client={f.client}><ThinkingControls {...props} {...changes} /></ApolloProvider>);
    await act(async () => {});
    expectResetOnly();
    expect(screen.queryByRole('button', { name: /Reset/ })).toBeNull();
    expect(f.readPreference).not.toHaveBeenCalled();
    expect(f.effective).not.toHaveBeenCalled();
    expect(f.reset).not.toHaveBeenCalled();
    expect(ensureSession).not.toHaveBeenCalled();
    f.client.stop();
  });
});
