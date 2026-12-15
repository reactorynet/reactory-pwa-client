import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import ToolsPanel from '../ToolsPanel';
import { mockMaterial, mockIl8n } from '../../__tests__/mockMaterial';
import { createMockReactorySDK, MockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';
import type { Provider, ProviderAuthStatus } from '../../hooks/useProviders';

// The panel's own children are covered by their own tests; they need Apollo and the content renderer.
jest.mock('../ModelSelector', () => ({ __esModule: true, default: () => null }));
jest.mock('../ProviderConfigDialog', () => ({ __esModule: true, default: () => null }));
jest.mock('@reactory/client-core/components/shared/hooks/useContentRender', () => ({
  useContentRender: () => ({ renderContent: (content: unknown) => content }),
}));

const provider = (id: string, name: string, authMethod: Provider['authMethod']): Provider => ({
  id,
  name,
  models: [],
  status: { available: true },
  capabilities: [],
  authMethod,
});

const configured = (providerId: string, signedIn: boolean): ProviderAuthStatus => ({
  provider: providerId,
  configured: true,
  isDefault: false,
  isAppDefault: false,
  signedIn,
});

const GATEWAY = provider('gateway', 'Example Gateway', 'OAUTH_DEVICE');
const KEYED = provider('keyed', 'Example Keyed', 'API_KEY');
const BEDROCK = provider('bedrock-eu', 'Amazon Bedrock (EU)', 'AWS_SIGV4');

interface Deferred {
  promise: Promise<void>;
  resolve: () => void;
  reject: (error: unknown) => void;
}

const deferred = (): Deferred => {
  let resolve: () => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const renderPanel = (
  onProviderAuthRemove: (providerId: string) => Promise<void>,
  reactory: MockReactorySDK,
  providers: Provider[] = [GATEWAY, KEYED],
  statuses: ProviderAuthStatus[] = [configured('gateway', true), configured('keyed', false)]
) =>
  render(
    <ToolsPanel
      open
      onClose={() => undefined}
      streamingEnabled={false}
      isStreaming={false}
      enabledTools={new Set<string>()}
      onStreamingToggle={() => undefined}
      onToolApprovalModeChange={() => undefined}
      onToolToggle={() => undefined}
      onToolExecute={() => undefined}
      modelOverride={null}
      onModelChange={() => undefined}
      providers={providers}
      providerAuthStatuses={statuses}
      onProviderAuthRemove={onProviderAuthRemove}
      Material={mockMaterial}
      toCamelCaseLabel={(value: string) => value}
      getToolIcon={() => 'build'}
      il8n={mockIl8n}
      reactory={reactory}
    />
  );

/** Clicks and lets the handler's promise settle, so its state updates land before the assertions. */
const clickAndSettle = async (name: string): Promise<void> => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });
};

describe('ToolsPanel provider auth removal', () => {
  it('shows why a sign-out failed instead of failing silently', async () => {
    const reactory = createMockReactorySDK();
    const onRemove = jest.fn().mockRejectedValue(new Error('The server could not remove the sign-in.'));
    renderPanel(onRemove, reactory);

    await clickAndSettle('Sign out');

    const alert = screen.getByRole('alert');
    expect(onRemove).toHaveBeenCalledWith('gateway');
    expect(alert.textContent).toContain('Could not sign out of Example Gateway.');
    expect(alert.textContent).toContain('The server could not remove the sign-in.');
    expect(reactory.logCalls).toEqual([
      {
        level: 'error',
        message: 'ToolsPanel: removing provider auth failed for gateway',
        params: { message: 'The server could not remove the sign-in.' },
      },
    ]);
  });

  it('words a failed removal of saved credentials as a removal', async () => {
    const onRemove = jest.fn().mockRejectedValue(new Error('Network error'));
    renderPanel(onRemove, createMockReactorySDK());

    await clickAndSettle('Remove');

    const alert = screen.getByRole('alert');
    expect(onRemove).toHaveBeenCalledWith('keyed');
    expect(alert.textContent).toContain('Could not remove the credentials for Example Keyed.');
    expect(alert.textContent).toContain('Network error');
  });

  it('shows no error when the removal succeeds', async () => {
    const reactory = createMockReactorySDK();
    const onRemove = jest.fn().mockResolvedValue(undefined);
    renderPanel(onRemove, reactory);

    await clickAndSettle('Sign out');

    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(reactory.logCalls).toEqual([]);
  });

  it('clears the earlier error when a retry succeeds', async () => {
    const onRemove = jest
      .fn()
      .mockRejectedValueOnce(new Error('First attempt failed'))
      .mockResolvedValueOnce(undefined);
    renderPanel(onRemove, createMockReactorySDK());

    await clickAndSettle('Sign out');
    expect(screen.getByRole('alert')).toBeTruthy();

    await clickAndSettle('Sign out');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(onRemove).toHaveBeenCalledTimes(2);
  });

  it('ignores further clicks while a removal is still running', async () => {
    const pending = deferred();
    const onRemove = jest.fn().mockReturnValue(pending.promise);
    renderPanel(onRemove, createMockReactorySDK());

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(onRemove).toHaveBeenCalledTimes(1);

    await act(async () => {
      pending.resolve();
      await pending.promise;
    });

    await clickAndSettle('Remove');
    expect(onRemove).toHaveBeenCalledTimes(2);
    expect(onRemove).toHaveBeenLastCalledWith('keyed');
  });
});

describe('ToolsPanel AWS (server credentials) providers', () => {
  it('shows an AWS chip and no Remove button', () => {
    renderPanel(jest.fn(), createMockReactorySDK(), [BEDROCK], [configured('bedrock-eu', false)]);
    expect(screen.getByText('AWS')).toBeTruthy();
    expect(screen.queryByText('Configured')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });
});
