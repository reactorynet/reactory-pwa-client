import { act, renderHook } from '@testing-library/react';
import useConversationOperations, { ConversationCreationConflict } from '../useConversationOperations';

const intent = { personaId: 'persona', resetModel: false };
const deferred = () => {
  let resolve!: (id: string | null) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<string | null>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

test('same intent joins even reentrantly and releases exactly once', async () => {
  const { result } = renderHook(() => useConversationOperations());
  const pending = deferred();
  const duplicate = jest.fn();
  let first!: Promise<string | null>, joined!: Promise<string | null>;
  const work = jest.fn(() => {
    joined = result.current.create({ ...intent }, duplicate);
    return pending.promise;
  });
  expect(result.current.isPending()).toBe(false);
  act(() => { first = result.current.create(intent, work); });
  expect(result.current.isPending()).toBe(true);
  expect(result.current.isPending('creation')).toBe(true);
  expect(result.current.isPending('model')).toBe(false);
  expect(result.current.pending).toBe('creation');
  await act(async () => { await Promise.resolve(); });
  expect(joined).toBe(first);
  expect(work).toHaveBeenCalledTimes(1);
  expect(duplicate).not.toHaveBeenCalled();
  await act(async () => { pending.resolve('session'); expect(await joined).toBe('session'); });
  expect(result.current.isPending()).toBe(false);
  expect(result.current.pending).toBeNull();
});

test.each([
  { ...intent, personaId: 'other' },
  { ...intent, resetModel: true },
  { ...intent, contextFromSessionId: 'source' },
])('different intent rejects explicitly without disturbing the owner: %j', async other => {
  const { result } = renderHook(() => useConversationOperations());
  const pending = deferred(), work = jest.fn();
  let first!: Promise<string | null>;
  act(() => { first = result.current.create(intent, () => pending.promise); });
  await expect(result.current.create(other, work)).rejects.toBeInstanceOf(ConversationCreationConflict);
  expect(work).not.toHaveBeenCalled();
  expect(result.current.isPending('creation')).toBe(true);
  await act(async () => { pending.resolve('original'); expect(await first).toBe('original'); });
});

test('model/thinking exclusion, default pending check and idempotent release', async () => {
  const { result } = renderHook(() => useConversationOperations());
  let release!: () => void;
  act(() => { release = result.current.begin('model')!; });
  expect(result.current.begin('thinking')).toBeNull();
  const work = jest.fn();
  expect(await result.current.create(intent, work)).toBeNull();
  expect(work).not.toHaveBeenCalled();
  act(() => { release(); release(); });
  expect(result.current.pending).toBeNull();
  expect(result.current.isPending()).toBe(false);
});

test('invalidated creation cannot release a newer owner', async () => {
  const { result } = renderHook(() => useConversationOperations());
  const pending = deferred();
  let first!: Promise<string | null>, release!: () => void;
  act(() => { first = result.current.create(intent, () => pending.promise); });
  act(() => { result.current.invalidate(); release = result.current.begin('thinking')!; });
  await act(async () => { pending.resolve('stale'); await first; });
  expect(result.current.pending).toBe('thinking');
  act(() => release());
  expect(result.current.isPending()).toBe(false);
});

test('rejection releases creation for retry; unmount detaches the owner', async () => {
  const { result, unmount } = renderHook(() => useConversationOperations());
  const pending = deferred();
  let first!: Promise<string | null>;
  act(() => { first = result.current.create(intent, () => pending.promise); });
  const rejected = expect(first).rejects.toThrow('Failed');
  await act(async () => { pending.reject(new Error('Failed')); await rejected; });
  expect(result.current.isPending()).toBe(false);
  act(() => { result.current.begin('thinking'); });
  unmount();
  expect(result.current.isPending()).toBe(false);
});
