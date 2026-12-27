import * as React from 'react';

type Kind = 'creation' | 'model' | 'thinking';
export interface CreationIntent { personaId: string; resetModel: boolean; contextFromSessionId?: string }
interface Operation { kind: Kind; release: () => void; promise?: Promise<string | null>; intentKey?: string }

export class ConversationCreationConflict extends Error {
  constructor() {
    super('A conversation is being created with different settings. Wait for it to finish or start a new chat.');
    this.name = 'ConversationCreationConflict';
  }
}

/** One owner for dependent conversation operations, including calls in the same render.
 * Navigation detaches the old owner; its completion cannot clear a newer busy state.
 * Model writes are exclusive (not optimistic/parallel), so server write order is deterministic.
 */
export default function useConversationOperations() {
  const operation = React.useRef<Operation | null>(null);
  const [pending, setPending] = React.useState<Kind | null>(null);
  const invalidate = React.useCallback(() => {
    operation.current = null;
    setPending(null);
  }, []);
  React.useEffect(() => () => { operation.current = null; }, []);
  const begin = React.useCallback((kind: Kind) => {
    if (operation.current) return null;
    const token: Operation = { kind, release: () => {
      if (operation.current !== token) return;
      operation.current = null;
      setPending(null);
    } };
    operation.current = token;
    setPending(kind);
    return token.release;
  }, []);
  const create = React.useCallback((intent: CreationIntent, work: () => Promise<string | null>) => {
    const intentKey = JSON.stringify([intent.personaId, intent.resetModel, intent.contextFromSessionId ?? null]);
    if (operation.current?.kind === 'creation') {
      return operation.current.intentKey === intentKey
        ? operation.current.promise!
        : Promise.reject(new ConversationCreationConflict());
    }
    const release = begin('creation');
    if (!release) return Promise.resolve(null);
    const token = operation.current!;
    token.intentKey = intentKey;
    // Publish the promise before invoking work: reentrant callers also join it.
    token.promise = Promise.resolve().then(work).finally(release);
    return token.promise;
  }, [begin]);
  const isPending = React.useCallback((kind?: Kind) =>
    kind ? operation.current?.kind === kind : operation.current !== null, []);
  return { pending, begin, create, invalidate, isPending };
}
