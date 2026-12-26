import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import ThinkingControls from '../ThinkingControls';
const query = jest.fn(); const mutate = jest.fn();
const client = { query, mutate };
jest.mock('@apollo/client', () => ({ ...jest.requireActual('@apollo/client'), useApolloClient: () => client }));
const model: any = { id: 'm', name: 'Model', thinking: { supported: true, canDisable: true, control: 'levels', levels: ['low', 'high'], effort: 'high' } };
beforeEach(() => { jest.clearAllMocks(); query.mockResolvedValue({ data: { ReactorEffectiveThinking: { source: 'model', effort: 'high' }, ReactorThinkingPreference: {} } }); mutate.mockResolvedValue({ data: { ReactorSetThinkingPreference: true } }); });
test('unknown capability is not presented as unsupported', () => { render(<ThinkingControls model={{ ...model, thinking: undefined }} />); expect(screen.getByText(/not configured/)).toBeTruthy(); expect(query).not.toHaveBeenCalled(); });
test('unsupported has no input', () => { render(<ThinkingControls model={{ ...model, thinking: { supported: false } }} />); expect(screen.getByText(/does not support/)).toBeTruthy(); expect(screen.queryByRole('combobox')).toBeNull(); });
test('loads exact provider/model preference', async () => { render(<ThinkingControls model={model} providerId="gateway" sessionId="s" />); await waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled()); expect(query.mock.calls[0][0].variables).toEqual({ chatSessionId: 's', providerId: 'gateway', modelId: 'm' }); });
test('reset persists empty preference without changing model', async () => { render(<ThinkingControls model={model} providerId="p" sessionId="s" />); const reset = screen.getByRole('button', { name: /Reset/ }); await waitFor(() => expect(reset).not.toBeDisabled()); fireEvent.click(reset); await waitFor(() => expect(mutate).toHaveBeenCalled()); expect(mutate.mock.calls[0][0].variables.preference).toEqual({}); expect(await screen.findByText(/Saved for this conversation/)).toBeTruthy(); });
test('busy disables settings', async () => { render(<ThinkingControls model={model} providerId="p" sessionId="s" busy />); await waitFor(() => expect(query).toHaveBeenCalled()); expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled(); expect(screen.getByText(/Available after this turn/)).toBeTruthy(); });
test('new chat explicitly creates session before editing', async () => { const ensure = jest.fn().mockResolvedValue('s'); render(<ThinkingControls model={model} providerId="p" ensureSession={ensure} />); expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled(); fireEvent.click(screen.getByRole('button', { name: /Create conversation/ })); await waitFor(() => expect(ensure).toHaveBeenCalled()); expect(mutate).not.toHaveBeenCalled(); });
test('load errors allow only exact-pair reset, not overwriting unknown preference', async () => { query.mockRejectedValue(new Error('Unavailable')); render(<ThinkingControls model={model} providerId="p" sessionId="s" />); expect(await screen.findByText('Unavailable')).toBeTruthy(); expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled(); expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled(); });
test('save failure is visible', async () => { mutate.mockRejectedValue(new Error('Save failed')); render(<ThinkingControls model={model} providerId="p" sessionId="s" />); const reset = screen.getByRole('button', { name: /Reset/ }); await waitFor(() => expect(reset).not.toBeDisabled()); fireEvent.click(reset); expect(await screen.findByText('Save failed')).toBeTruthy(); expect(screen.queryByText(/Saved for/)).toBeNull(); });
test('stale load cannot replace another model preference', async () => { let finish: any; query.mockImplementationOnce(() => new Promise(r => { finish = r; })); const { rerender } = render(<ThinkingControls model={model} providerId="p" sessionId="s" />); rerender(<ThinkingControls model={{ ...model, id: 'm2' }} providerId="p" sessionId="s" />); await waitFor(() => expect(query).toHaveBeenCalledTimes(2)); finish({ data: { ReactorThinkingPreference: { effort: 'obsolete' } } }); await waitFor(() => expect(screen.queryByText(/obsolete/)).toBeNull()); });
test('budget automatic and custom are distinct options', async () => { render(<ThinkingControls model={{ ...model, thinking: { supported: true, control: 'budget', canDisable: false, budgetMin: 1024, budgetMax: 4096, supportsAutoBudget: true } }} providerId="p" sessionId="s" />); await waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled()); fireEvent.mouseDown(screen.getByRole('combobox')); expect(screen.getByRole('option', { name: 'Automatic' })).toBeTruthy(); expect(screen.getByRole('option', { name: 'Custom' })).toBeTruthy(); });
test('choosing a level sends exact value, never a numeric approximation', async () => {
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />);
  await waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled());
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Effort' }));
  fireEvent.click(screen.getByRole('option', { name: 'low' }));
  fireEvent.click(screen.getByRole('button', { name: /Apply/ }));
  await waitFor(() => expect(mutate).toHaveBeenCalled());
  expect(mutate.mock.calls[0][0].variables.preference).toEqual({ enabled: undefined, effort: 'low' });
});
test('off clears effort instead of sending contradictory fields', async () => {
  query.mockResolvedValue({ data: { ReactorEffectiveThinking: { source: 'conversation', effort: 'high' }, ReactorThinkingPreference: { effort: 'high' } } });
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />);
  await waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled());
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Thinking' }));
  fireEvent.click(screen.getByRole('option', { name: 'Disabled' }));
  fireEvent.click(screen.getByRole('button', { name: /Apply/ }));
  await waitFor(() => expect(mutate).toHaveBeenCalled());
  expect(mutate.mock.calls[0][0].variables.preference).toEqual({ enabled: false });
});

const loaded = async () => waitFor(() => expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled());
const select = (name: string, option: string) => { fireEvent.mouseDown(screen.getByRole('combobox', { name })); fireEvent.click(screen.getByRole('option', { name: option })); };
const response = (preference = {}, effective: any = { source: 'model', enabled: true, effort: 'high' }) => ({ data: { ReactorThinkingPreference: preference, ReactorEffectiveThinking: effective } });
const budget = { ...model, thinking: { supported: true, canDisable: true, control: 'budget', budgetMin: 100, budgetMax: 1000, budgetStep: 100, defaultBudget: 200, supportsAutoBudget: true } };

test('renders authoritative mixed provenance, explicit false and explanation', async () => {
  query.mockResolvedValue(response({}, { source: 'mixed', enabled: false, automatic: false, budgetTokens: 2048, effort: 'high', sources: { enabled: 'persona', effort: 'conversation', budgetTokens: 'model', automatic: 'provider' }, explanation: 'Suppressed for structured output.' }));
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  expect(screen.getByText('Effective thinking — mixed')).toBeInTheDocument();
  expect(screen.getByText('Enabled: No — persona')).toBeInTheDocument();
  expect(screen.getByText('Automatic: No — provider')).toBeInTheDocument();
  expect(screen.getByText('Thinking tokens: 2048 — model')).toBeInTheDocument();
  expect(screen.getByText('Effort: high — conversation')).toBeInTheDocument();
  expect(screen.getByText('Suppressed for structured output.')).toBeInTheDocument();
});

test('reset refreshes effective settings instead of inferring defaults', async () => {
  query.mockResolvedValueOnce(response({ effort: 'low' }, { source: 'conversation', effort: 'low' }))
    .mockResolvedValueOnce(response({}, { source: 'persona', enabled: false, explanation: 'Persona disables thinking.' }));
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText('Persona disables thinking.')).toBeInTheDocument();
  expect(screen.queryByText('Effort: low — conversation')).toBeNull();
  expect(query).toHaveBeenCalledTimes(2);
});

test('distinguishes loading from saving and reloads a failed initial request', async () => {
  let reject!: (e: Error) => void;
  query.mockReturnValueOnce(new Promise((_, r) => { reject = r; }));
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />);
  expect(screen.getByText('Loading thinking settings…')).toHaveAttribute('role', 'status');
  expect(screen.queryByText('Saving thinking settings…')).toBeNull();
  await act(async () => { reject(new Error('Offline')); });
  fireEvent.click(screen.getByRole('button', { name: /Reload thinking/ })); await loaded();
  expect(screen.queryByText('Offline')).toBeNull();
});

test('fails closed on missing effective API and provides in-place retry', async () => {
  query.mockResolvedValueOnce({ data: { ReactorThinkingPreference: {} } });
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />);
  expect(await screen.findByText(/Effective thinking settings are unavailable/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Reload thinking/ })); await loaded();
});

test('failed refresh after committed save removes stale provenance and permits reload', async () => {
  query.mockResolvedValueOnce(response()).mockRejectedValueOnce(new Error('Refresh failed')).mockResolvedValueOnce(response({}, { source: 'provider', automatic: true }));
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText('Refresh failed')).toBeInTheDocument();
  expect(screen.queryByText(/Effective thinking/)).toBeNull();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Reload thinking/ })); await loaded();
  expect(screen.getByText('Automatic: Yes — provider')).toBeInTheDocument();
});

test.each([null, false, { __typename: 'ReactorErrorResponse' }])('rejects unsuccessful mutation payload %j without claiming save', async value => {
  mutate.mockResolvedValue({ data: { ReactorSetThinkingPreference: value } });
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText('Thinking settings were not saved.')).toBeInTheDocument();
  expect(screen.queryByText(/Saved for this/)).toBeNull();
});

test('holds shared operation lock through refresh and releases after unmount', async () => {
  let finish!: (x: any) => void; const release = jest.fn(), begin = jest.fn(() => release);
  mutate.mockReturnValueOnce(new Promise(r => { finish = r; }));
  const { unmount } = render(<ThinkingControls model={model} providerId="p" sessionId="s" beginOperation={begin} />); await loaded();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(begin).toHaveBeenCalledTimes(1); expect(release).not.toHaveBeenCalled();
  expect(screen.getByText('Saving thinking settings…')).toHaveAttribute('role', 'status');
  unmount(); await act(async () => { finish({ data: { ReactorSetThinkingPreference: true } }); });
  expect(release).toHaveBeenCalledTimes(1); expect(query).toHaveBeenCalledTimes(1);
});

test('does not save when shared lock is held before the busy prop updates', async () => {
  const begin = jest.fn(() => null);
  render(<ThinkingControls model={model} providerId="p" sessionId="s" beginOperation={begin} />); await loaded();
  fireEvent.click(screen.getByRole('button', { name: /Reset/ })); expect(mutate).not.toHaveBeenCalled();
});

test.each(['session', 'provider', 'model'])('drops stale save and draft across %s switch', async kind => {
  let finish!: (x: any) => void; mutate.mockReturnValueOnce(new Promise(r => { finish = r; }));
  const props = { model, providerId: 'p', sessionId: 's' };
  const { rerender } = render(<ThinkingControls {...props} />); await loaded();
  select('Effort', 'low'); fireEvent.click(screen.getByRole('button', { name: /Apply/ }));
  query.mockResolvedValue(response({}, { source: 'provider', effort: 'high' }));
  rerender(<ThinkingControls {...props} {...(kind === 'session' ? { sessionId: 's2' } : kind === 'provider' ? { providerId: 'p2' } : { model: { ...model, id: 'm2' } })} />); await loaded();
  await act(async () => { finish({ data: { ReactorSetThinkingPreference: true } }); });
  expect(screen.queryByText(/Saved for this/)).toBeNull(); expect(screen.getByRole('combobox', { name: 'Effort' })).toHaveTextContent('Use default');
  expect(screen.getByText('Effort: high — provider')).toBeInTheDocument();
});

test('metadata narrowing reloads previously valid saved values successfully', async () => {
  query.mockResolvedValue(response({ effort: 'low' }, { source: 'conversation', effort: 'low' }));
  const { rerender } = render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  select('Effort', 'high'); // Unsaved draft becomes invalid when metadata narrows.
  rerender(<ThinkingControls model={{ ...model, thinking: { ...model.thinking, levels: ['low'] } }} providerId="p" sessionId="s" />); await loaded();
  expect(query).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('combobox', { name: 'Effort' })).toHaveTextContent('low');
  expect(screen.queryByText(/no longer supported/)).toBeNull();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: /Reset/ })).not.toBeDisabled();
});

test('rejected saved preference permits reset and authoritative refresh, not Apply', async () => {
  query.mockRejectedValueOnce(new Error('effort is not an allowed level'))
    .mockResolvedValueOnce(response({}, { source: 'model', effort: 'high' }));
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />);
  expect(await screen.findByText(/Saved thinking settings are no longer supported/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: 'Effort' })).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(await screen.findByText(/Saved for this conversation/)).toBeInTheDocument();
  expect(mutate.mock.calls[0][0].variables).toEqual({ chatSessionId: 's', providerId: 'p', modelId: 'm', preference: {} });
  expect(query).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Effort: high — model')).toBeInTheDocument();
});

test('failed initial load reset still respects busy and the shared operation lock', async () => {
  query.mockRejectedValue(new Error('Unavailable'));
  const begin = jest.fn(() => null);
  const { rerender } = render(<ThinkingControls model={model} providerId="p" sessionId="s" busy beginOperation={begin} />);
  await screen.findByText('Unavailable');
  expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled();
  rerender(<ThinkingControls model={model} providerId="p" sessionId="s" beginOperation={begin} />);
  fireEvent.click(screen.getByRole('button', { name: /Reset/ }));
  expect(begin).toHaveBeenCalled(); expect(mutate).not.toHaveBeenCalled();
});

test('metadata loading is not mistaken for an unconfigured model', () => {
  const { rerender } = render(<ThinkingControls metadataLoading />);
  expect(screen.getByRole('status')).toHaveTextContent('Loading thinking capabilities');
  expect(screen.queryByText(/not configured/)).toBeNull(); expect(query).not.toHaveBeenCalled();
  rerender(<ThinkingControls />);
  expect(screen.getByText(/not configured/)).toBeInTheDocument();
});

test.each(['', '0', '150', '1100', '100.5'])('validates custom budget %s without sending', async value => {
  render(<ThinkingControls model={budget} providerId="p" sessionId="s" />); await loaded();
  select('Budget mode', 'Custom'); fireEvent.change(screen.getByRole('spinbutton', { name: 'Thinking tokens' }), { target: { value } });
  expect(screen.getByRole('spinbutton')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByRole('button', { name: /Apply/ })).toBeDisabled(); expect(mutate).not.toHaveBeenCalled();
});

test('custom, automatic and default budget send mutually exclusive values', async () => {
  render(<ThinkingControls model={budget} providerId="p" sessionId="s" />); await loaded();
  select('Budget mode', 'Custom');
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '500' } });
  fireEvent.click(screen.getByRole('button', { name: /Apply/ })); await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1)); await loaded();
  expect(mutate.mock.calls[0][0].variables.preference).toEqual({ enabled: undefined, budgetTokens: 500 });
  select('Budget mode', 'Automatic'); fireEvent.click(screen.getByRole('button', { name: /Apply/ })); await waitFor(() => expect(mutate).toHaveBeenCalledTimes(2)); await loaded();
  expect(mutate.mock.calls[1][0].variables.preference).toEqual({ enabled: undefined, automatic: true });
  select('Budget mode', 'Custom'); select('Budget mode', 'Use default');
  expect(screen.queryByRole('spinbutton')).toBeNull();
});

test('enable and inherit preserve effort; off disables effort', async () => {
  render(<ThinkingControls model={model} providerId="p" sessionId="s" />); await loaded();
  select('Thinking', 'Enabled'); select('Effort', 'low'); select('Thinking', 'Use default');
  fireEvent.click(screen.getByRole('button', { name: /Apply/ })); await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1)); await loaded();
  expect(mutate.mock.calls[0][0].variables.preference).toEqual({ enabled: undefined, effort: 'low' });
  select('Thinking', 'Disabled'); expect(screen.getByRole('combobox', { name: 'Effort' })).toHaveAttribute('aria-disabled', 'true');
});

test('untunable enablement and translations remain accessible', async () => {
  const t = jest.fn((key, { defaultValue }) => defaultValue);
  render(<ThinkingControls model={{ ...model, thinking: { supported: true, control: 'none' } }} providerId="p" sessionId="s" t={t} />); await loaded();
  expect(screen.getByText(/enablement is managed/)).toBeInTheDocument();
  expect(screen.getByText(/does not expose an adjustable/)).toBeInTheDocument();
  expect(t).toHaveBeenCalledWith('reactor.client.thinking.effective', { defaultValue: 'Effective thinking' });
});

test.each([null, 'error'])('creation failure %s is recoverable and never saves preference', async mode => {
  const ensure = mode === 'error' ? jest.fn().mockRejectedValue(new Error('Create failed')) : jest.fn().mockResolvedValue(null);
  render(<ThinkingControls model={model} providerId="p" ensureSession={ensure} />);
  fireEvent.click(screen.getByRole('button', { name: /Create conversation/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent(mode === 'error' ? 'Create failed' : 'Could not create');
  expect(screen.getByRole('button', { name: /Create conversation/ })).not.toBeDisabled(); expect(mutate).not.toHaveBeenCalled();
});

test('no provider identity cannot query or write', () => {
  render(<ThinkingControls model={model} sessionId="s" />);
  expect(query).not.toHaveBeenCalled(); expect(screen.getByRole('button', { name: /Reset/ })).toBeDisabled();
});
