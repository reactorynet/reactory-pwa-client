import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { withChatDeadline } from './chatLoadDeadline';

interface NavigationOptions {
  personasLoading: boolean;
  personas: Array<{ id: string }>;
  personasError?: Error | null;
  retryPersonas?: () => void;
  selectedPersonaId?: string;
  selectPersona: (id: string) => void;
  chatState: { id?: string; personaId?: string };
  chatLoading: boolean;
  chatLoadError?: string | null;
  loadChat: (id: string) => Promise<unknown>;
  cancelChatLoad: () => void;
  newChat: (owner?: any) => Promise<string | null>;
  transferToPersona: (persona: any, from?: string) => Promise<string | null>;
  getMostRecentChatForPersona: (id: string) => Promise<any>;
  refreshChatList: (patch: any, options?: any) => Promise<unknown>;
  autoResume: boolean;
  useCase: string;
  edges: any[];
}

/**
 * Sole owner of session selection. UI handlers express an intent; only this
 * controller loads its route. Every await is fenced by route/scope/lifecycle
 * ownership, including probes and creation (not just conversation reads).
 */
export default function useChatNavigation(options: NavigationOptions) {
  const location = useLocation();
  const navigate = useNavigate();
  const latest = React.useRef(options);
  latest.current = options;
  const route = React.useRef(location);
  route.current = location;
  const scope = JSON.stringify([options.useCase, options.edges, options.autoResume]);
  const latestScope = React.useRef(scope);
  latestScope.current = scope;
  const generation = React.useRef(0);
  const mounted = React.useRef(true);
  const [attempt, retry] = React.useReducer(n => n + 1, 0);
  const [resolving, setResolving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const catalogKey = options.personas.map(p => p.id).join('|');

  React.useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; generation.current += 1; };
  }, []);

  const navigateSession = React.useCallback((id: string, personaId?: string, replace = false) => {
    const params = new URLSearchParams(route.current.search);
    params.set('sessionId', id);
    if (personaId) params.set('personaId', personaId);
    else params.delete('personaId');
    navigate({ pathname: route.current.pathname, search: `?${params}` }, { replace });
  }, [navigate]);

  const implicitRoute = !new URLSearchParams(location.search).get('sessionId');
  const catalogStatus = implicitRoute ? `${options.personasLoading}:${catalogKey}:${options.personasError?.message || ''}` : '';

  React.useEffect(() => {
    const ticket = ++generation.current;
    const key = location.key;
    const current = () => mounted.current && generation.current === ticket &&
      route.current.key === key && latestScope.current === scope;
    const params = new URLSearchParams(location.search);
    const sessionId = params.get('sessionId');
    const requestedPersona = params.get('personaId');
    const api = latest.current;
    setError(null);
    setResolving(false);

    // Explicit conversation reads do not depend on the persona catalog. The
    // server record supplies ownership, even for old URLs with a removed agent.
    if (sessionId) {
      if (api.personas.some(p => p.id === requestedPersona)) api.selectPersona(requestedPersona!);
      void api.loadChat(sessionId).catch(err => {
        if (current()) setError(err?.message || 'Unable to load conversation.');
      });
    } else if (!api.personasLoading) {
      if (api.personasError) {
        setError(api.personasError.message);
        return () => { generation.current += 1; latest.current.cancelChatLoad(); };
      }
      const personaId = requestedPersona || api.selectedPersonaId || api.personas[0]?.id;
      if (!personaId || !api.personas.some(p => p.id === personaId)) {
        setError('The requested agent is unavailable. Select another agent or retry.');
      } else {
        api.selectPersona(personaId);
        setResolving(true);
        void (async () => {
          try {
            const recent = api.autoResume
              ? await withChatDeadline(api.getMostRecentChatForPersona(personaId))
              : null;
            if (!current()) return;
            if (recent?.id) {
              navigateSession(recent.id, recent.personaId || personaId, true);
            } else {
              // Allow the selected persona to commit before calling the latest
              // factory implementation. Creation receives an explicit owner.
              const id = await latest.current.newChat(api.personas.find(p => p.id === personaId));
              if (!current()) return;
              if (!id) throw new Error('The conversation could not be created.');
              navigateSession(id, personaId, true);
            }
          } catch (err) {
            if (current()) setError(err?.message || 'Unable to resume conversation.');
          } finally {
            if (current()) setResolving(false);
          }
        })();
      }
    }
    return () => {
      if (generation.current === ticket) generation.current += 1;
      latest.current.cancelChatLoad();
    };
    // Session state is intentionally NOT a dependency: adopting a fetched
    // record must not restart its own load or resurrect the previous URL.
  }, [location.key, location.pathname, location.search, scope, attempt, catalogStatus]);

  // Reconcile the header from the server owner, never from an outgoing record.
  React.useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (options.chatLoading || options.chatState.id !== params.get('sessionId')) return;
    const owner = options.chatState.personaId;
    if (owner && options.personas.some(p => p.id === owner)) options.selectPersona(owner);
  }, [location.search, options.chatState.id, options.chatState.personaId, options.chatLoading, catalogKey]);

  // Display queries are independent of session loading/creation and cannot
  // hold navigation hostage. The list controller already scopes its responses.
  React.useEffect(() => {
    if (!options.selectedPersonaId) return;
    void latest.current.refreshChatList({
      personaId: options.selectedPersonaId, use_case: options.useCase, edges: options.edges,
    }, { preserveWindow: false }).catch(() => {});
  }, [options.selectedPersonaId, scope]);

  const selectSession = React.useCallback((id: string, personaId?: string, replace = false) => {
    if (!id) return;
    ++generation.current;
    latest.current.cancelChatLoad();
    const params = new URLSearchParams(route.current.search);
    if (params.get('sessionId') === id && (!personaId || params.get('personaId') === personaId)) retry();
    else navigateSession(id, personaId, replace);
  }, [navigateSession]);

  const selectAgent = React.useCallback((personaId: string) => {
    ++generation.current;
    latest.current.cancelChatLoad();
    const params = new URLSearchParams(route.current.search);
    params.delete('sessionId');
    params.set('personaId', personaId);
    latest.current.selectPersona(personaId);
    navigate({ pathname: route.current.pathname, search: `?${params}` });
  }, [navigate]);

  const create = React.useCallback(async (targetPersona?: any) => {
    const ticket = ++generation.current;
    const key = route.current.key;
    const ownerScope = latestScope.current;
    const current = () => mounted.current && generation.current === ticket &&
      route.current.key === key && latestScope.current === ownerScope;
    latest.current.cancelChatLoad();
    setError(null);
    setResolving(true);
    try {
      const api = latest.current;
      const owner = targetPersona?.id || api.selectedPersonaId;
      const id = targetPersona
        ? await api.transferToPersona(targetPersona, api.chatState.id)
        : await api.newChat();
      if (!current()) return;
      if (!id) throw new Error('The conversation could not be created.');
      navigateSession(id, owner);
    } catch (err) {
      if (current()) setError(err?.message || 'Unable to create conversation.');
    } finally {
      if (current()) setResolving(false);
    }
  }, [navigateSession]);

  const retryLoad = React.useCallback(() => {
    if (latest.current.personasError && !new URLSearchParams(route.current.search).get('sessionId')) {
      latest.current.retryPersonas?.();
    }
    retry();
  }, []);
  return { selectSession, selectAgent, create, retry: retryLoad, resolving, error: error || options.chatLoadError };
}
