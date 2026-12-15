import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { ProviderSignInPrompt } from '../ProviderSignIn';
import { mockMaterial } from '../../__tests__/mockMaterial';
import type { ProviderSignInChallenge, ProviderSignInResult } from '../../hooks/useProviders';

/**
 * The sign-in inside a chat error card: when the server says a failure is fixed by signing
 * in (an expired AWS SSO session), the card shows the code at once, then offers to send
 * the failed message again.
 */

type ChildrenProps = { children?: React.ReactNode };
const MockButton = ({ children, onClick, href }: ChildrenProps & { onClick?: () => void; href?: string }) =>
  href ? <a href={href}>{children}</a> : <button type="button" onClick={onClick}>{children}</button>;

const Material = {
  ...mockMaterial,
  MaterialCore: { ...mockMaterial.MaterialCore, Button: MockButton },
} as unknown as Reactory.Client.Web.IMaterialModule;

const t = (_key: string, defaultValue: string) => defaultValue;

const challenge: ProviderSignInChallenge = {
  providerId: 'bedrock-eu',
  userCode: 'AWSC-ODE1',
  verificationUri: 'https://device.sso.eu-central-1.amazonaws.com/',
  verificationUriComplete: 'https://device.sso.eu-central-1.amazonaws.com/?user_code=AWSC-ODE1',
  expiresAt: '2030-01-01T00:10:00.000Z',
  intervalSeconds: 5,
};

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

describe('ProviderSignInPrompt', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderPrompt = (pollResults: ProviderSignInResult[], onRetry = jest.fn()) => {
    const startSignIn = jest.fn<Promise<ProviderSignInChallenge>, [string]>().mockResolvedValue(challenge);
    const pollSignIn = jest.fn<Promise<ProviderSignInResult>, [string]>();
    pollResults.forEach((result) => pollSignIn.mockResolvedValueOnce(result));
    pollSignIn.mockResolvedValue({ state: 'PENDING' });
    render(
      <ProviderSignInPrompt
        providerId="bedrock-eu"
        startSignIn={startSignIn}
        pollSignIn={pollSignIn}
        onRetry={onRetry}
        Material={Material}
        t={t}
      />
    );
    return { startSignIn, pollSignIn, onRetry };
  };

  it('starts the sign-in by itself and shows the code and the sign-in link', async () => {
    const { startSignIn } = renderPrompt([]);
    await advance(0);

    expect(startSignIn).toHaveBeenCalledTimes(1);
    expect(startSignIn).toHaveBeenCalledWith('bedrock-eu');
    expect(screen.getByText('AWSC-ODE1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open sign-in page' })).toHaveAttribute('href', challenge.verificationUriComplete);
  });

  it('offers to send the message again once the sign-in completes', async () => {
    const { pollSignIn, onRetry } = renderPrompt([{ state: 'PENDING' }, { state: 'COMPLETE' }]);
    await advance(0);
    await advance(5000);
    await advance(5000);

    expect(pollSignIn).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Signed in.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Send the message again' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('shows why the sign-in failed and lets the user start again', async () => {
    const { startSignIn } = renderPrompt([{ state: 'ERROR', message: 'only an administrator can do it' }]);
    await advance(0);
    await advance(5000);

    expect(screen.getByText('only an administrator can do it')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    });
    expect(startSignIn).toHaveBeenCalledTimes(2);
  });

  it('shows a refused start, such as a user who is not an administrator', async () => {
    const startSignIn = jest.fn().mockRejectedValue(new Error('only an administrator can do it'));
    render(
      <ProviderSignInPrompt providerId="bedrock-eu" startSignIn={startSignIn} pollSignIn={jest.fn()} Material={Material} t={t} />
    );
    await advance(0);
    expect(screen.getByText('only an administrator can do it')).toBeInTheDocument();
  });
});
