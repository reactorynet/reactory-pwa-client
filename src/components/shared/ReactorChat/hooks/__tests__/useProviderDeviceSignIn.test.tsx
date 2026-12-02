import { renderHook, act } from '@testing-library/react';
import { useProviderDeviceSignIn } from '../useProviderDeviceSignIn';
import type { ProviderSignInChallenge, ProviderSignInResult } from '../useProviders';

const NOW = new Date('2030-01-01T00:00:00.000Z').getTime();

const makeChallenge = (overrides: Partial<ProviderSignInChallenge> = {}): ProviderSignInChallenge => ({
  providerId: 'gateway',
  userCode: 'ABCD-EFGH',
  verificationUri: 'https://gateway.example.com/device',
  verificationUriComplete: 'https://gateway.example.com/device?user_code=ABCD-EFGH',
  expiresAt: new Date(NOW + 10 * 60 * 1000).toISOString(),
  intervalSeconds: 5,
  ...overrides,
});

const result = (state: ProviderSignInResult['state'], extra: Partial<ProviderSignInResult> = {}): ProviderSignInResult => ({
  state,
  message: null,
  auth: null,
  ...extra,
});

const advance = async (ms: number) => {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
};

describe('useProviderDeviceSignIn', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const setup = (
    poll: jest.Mock<Promise<ProviderSignInResult>, [string]>,
    challenge: ProviderSignInChallenge = makeChallenge(),
    active = true
  ) => {
    const startSignIn = jest.fn<Promise<ProviderSignInChallenge>, [string]>().mockResolvedValue(challenge);
    const rendered = renderHook(
      (props: { active: boolean }) =>
        useProviderDeviceSignIn({ providerId: 'gateway', active: props.active, startSignIn, pollSignIn: poll }),
      { initialProps: { active } }
    );
    return { ...rendered, startSignIn };
  };

  it('starts, exposes the challenge and waits one interval before the first poll', async () => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue(result('PENDING'));
    const { result: hook, startSignIn } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    expect(startSignIn).toHaveBeenCalledWith('gateway');
    expect(hook.current.phase).toBe('waiting');
    expect(hook.current.challenge?.userCode).toBe('ABCD-EFGH');

    await advance(4999);
    expect(poll).not.toHaveBeenCalled();
    await advance(1);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it('keeps polling through PENDING and adds 5 seconds after SLOW_DOWN', async () => {
    const poll = jest
      .fn<Promise<ProviderSignInResult>, [string]>()
      .mockResolvedValueOnce(result('PENDING'))
      .mockResolvedValueOnce(result('SLOW_DOWN'))
      .mockResolvedValue(result('PENDING'));
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    expect(poll).toHaveBeenCalledTimes(1);
    await advance(5000);
    expect(poll).toHaveBeenCalledTimes(2);

    // Interval is now 10s and stays there.
    await advance(9999);
    expect(poll).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(poll).toHaveBeenCalledTimes(3);
    await advance(10000);
    expect(poll).toHaveBeenCalledTimes(4);
    expect(hook.current.phase).toBe('waiting');
  });

  it('stops at COMPLETE and exposes the returned auth', async () => {
    const poll = jest
      .fn<Promise<ProviderSignInResult>, [string]>()
      .mockResolvedValueOnce(result('PENDING'))
      .mockResolvedValueOnce(
        result('COMPLETE', {
          auth: {
            provider: 'gateway',
            configured: true,
            isDefault: true,
            isAppDefault: false,
            signedIn: true,
            signedInAs: 'user@example.com',
          },
        })
      );
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(10000);
    expect(hook.current.phase).toBe('complete');
    expect(hook.current.auth?.signedInAs).toBe('user@example.com');

    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  it.each(['EXPIRED', 'DENIED', 'ERROR'] as const)('stops at %s and reports the message', async (state) => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue(result(state, { message: `${state} message` }));
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    expect(hook.current.phase).toBe('failed');
    expect(hook.current.failure).toEqual({ state, message: `${state} message` });

    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it('stops without polling again once the challenge expires', async () => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue(result('PENDING'));
    const { result: hook } = setup(poll, makeChallenge({ expiresAt: new Date(NOW + 12000).toISOString() }));

    await act(async () => {
      await hook.current.start();
    });
    await advance(10000);
    expect(poll).toHaveBeenCalledTimes(2);
    await advance(2000);
    expect(hook.current.phase).toBe('failed');
    expect(hook.current.failure?.state).toBe('EXPIRED');
    expect(poll).toHaveBeenCalledTimes(2);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stops polling when it becomes inactive (dialog closed)', async () => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue(result('PENDING'));
    const { result: hook, rerender } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    expect(poll).toHaveBeenCalledTimes(1);

    rerender({ active: false });
    expect(hook.current.phase).toBe('idle');
    expect(jest.getTimerCount()).toBe(0);
    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it('stops polling on unmount', async () => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue(result('PENDING'));
    const { result: hook, unmount } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    unmount();
    await advance(60000);
    expect(poll).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('ignores a poll response that arrives after a reset', async () => {
    let resolvePoll: (value: ProviderSignInResult) => void = () => undefined;
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockImplementation(
      () => new Promise<ProviderSignInResult>((resolve) => { resolvePoll = resolve; })
    );
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    act(() => hook.current.reset());
    await act(async () => {
      resolvePoll(result('PENDING'));
    });
    expect(hook.current.phase).toBe('idle');
    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('reports a failure when a poll rejects mid-sign-in', async () => {
    const poll = jest
      .fn<Promise<ProviderSignInResult>, [string]>()
      .mockResolvedValueOnce(result('PENDING'))
      .mockRejectedValueOnce(new Error('network down'));
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    expect(poll).toHaveBeenCalledTimes(1);

    await advance(5000);
    expect(poll).toHaveBeenCalledTimes(2);
    expect(hook.current.phase).toBe('failed');
    expect(hook.current.failure).toEqual({ state: 'ERROR', message: 'network down' });

    // Terminal: no timer left and no further polling.
    expect(jest.getTimerCount()).toBe(0);
    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it('ignores a poll rejection that arrives after a reset', async () => {
    let rejectPoll: (reason: Error) => void = () => undefined;
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>().mockImplementation(
      () => new Promise<ProviderSignInResult>((_resolve, reject) => { rejectPoll = reject; })
    );
    const { result: hook } = setup(poll);

    await act(async () => {
      await hook.current.start();
    });
    await advance(5000);
    act(() => hook.current.reset());
    await act(async () => {
      rejectPoll(new Error('late failure'));
    });

    expect(hook.current.phase).toBe('idle');
    expect(hook.current.failure).toBeNull();
    // Let pending renderer work settle, as in the resolving case above.
    await advance(60000);
    expect(poll).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('reports a failure when starting the sign-in throws', async () => {
    const poll = jest.fn<Promise<ProviderSignInResult>, [string]>();
    const startSignIn = jest.fn<Promise<ProviderSignInChallenge>, [string]>().mockRejectedValue(new Error('not allowed'));
    const { result: hook } = renderHook(() =>
      useProviderDeviceSignIn({ providerId: 'gateway', active: true, startSignIn, pollSignIn: poll })
    );

    await act(async () => {
      await hook.current.start();
    });
    expect(hook.current.phase).toBe('failed');
    expect(hook.current.failure).toEqual({ state: 'ERROR', message: 'not allowed' });
  });
});
