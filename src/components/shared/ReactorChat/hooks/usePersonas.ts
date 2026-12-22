import React from 'react';
import { IAIPersona, UXChatMessage } from '../types';
import { withChatDeadline } from './chatLoadDeadline';
import { useSearchParams } from 'react-router-dom';

interface ReactorPersonasHookResult {
  personas: IAIPersona[];
  isLoaded: boolean
  loading: boolean;
  error: Error | null;
  selectPersona: (personaId: string) => void;
  getPersona: (personaId: string) => IAIPersona | undefined;
  activePersona: IAIPersona | null;
  retry: () => void;
}

interface ReactorPersonasHookOptions { 
  reactory: Reactory.Client.ReactorySDK
  onMessage: (message: UXChatMessage) => void
  onError: (error: Error) => void
  onToolCall?: (message: string) => void
  onMacroCall?: (message: string) => void
  intialPersonaId?: string | null
}

type ReactorPersonasHook = (props: ReactorPersonasHookOptions) => ReactorPersonasHookResult; 

const PERSONAS_QUERY = `
query GetReactorPersonas {
    ReactorPersonas {
      id
      name
      modelId
      provider
      defaultGreeting
      description
      avatar          
      createdAt
      updatedAt
      appearance {
        voice
        face
        hair
        body
        clothes
        accessories
        metrics { height weight age }
        skin { color tone }
        artefacts { type name format data url }
      }
      macros {      
        name
        nameSpace
        version
        description
        icon
        runat
        alias
      }
      tools {        
        type        
        propsMap
        function {
          name
          icon
          description
          parameters 
        }
        modes
        safeForAutoExecution
      }
    }
  }
`;
const usePersonas: ReactorPersonasHook = (props) => { 

  const { 
    reactory, 
    onMessage, 
    onError, 
    onToolCall, 
    onMacroCall,
    intialPersonaId = null,  
  } = props;

const [personas, setPersonas] = React.useState<IAIPersona[]>([]);
const [isLoaded, setIsLoaded] = React.useState<boolean>(false);
const [loading, setLoading] = React.useState<boolean>(true);
const [error, setError] = React.useState<Error | null>(null);
const [activePersona, setActivePersona] = React.useState<IAIPersona | null>(null);
const [searchParams] = useSearchParams();
const personaId = intialPersonaId || searchParams.get('personaId');
const requestedId = React.useRef(personaId);
requestedId.current = personaId;
const [attempt, retry] = React.useReducer(n => n + 1, 0);

React.useEffect(() => {
  let cancelled = false;
  setLoading(true);
  setError(null);
  void (async () => {
    try {
      const response = await withChatDeadline(reactory.graphqlQuery<{ ReactorPersonas: IAIPersona[] }, {}>(PERSONAS_QUERY, {}, { fetchPolicy: 'network-only' }));
      if (cancelled) return;
      if (response.error) throw new Error(response.error.message);
      const list = response.data?.ReactorPersonas;
      if (!Array.isArray(list) || list.length === 0) throw new Error('No personas available. Please retry.');
      setPersonas(list);
      setIsLoaded(true);
      setActivePersona(prev => list.find(p => p.id === requestedId.current)
        || list.find(p => p.id === prev?.id) || list[0]);
    } catch (err) {
      if (!cancelled) setError(err);
    } finally {
      if (!cancelled) setLoading(false);
    }
  })();
  return () => { cancelled = true; };
}, [reactory, attempt]);

  // Stable identity: this is handed to ChatHistoryPanel, where it keys the
  // `groupedChats` memo. As a plain function it was new on every render, so the
  // whole chat list was regrouped and re-sorted on every pass of the parent.
  const getPersona = React.useCallback((personaId: string): IAIPersona | undefined => {
    return personas.find(persona => persona.id === personaId);
  }, [personas]);

  // Likewise stable — ReactorChat lists this in two effect dependency arrays.
  const selectPersona = React.useCallback((personaId: string) => {
    const selected = personas.find(persona => persona.id === personaId);
    if (selected) {
      setActivePersona(selected);
      // Note: Don't call setSearchParams here as it will cause loops.
      // The URL management should be handled by the parent component.
    }
  }, [personas]);

return {
    personas,
    loading,
    isLoaded,
    error,
    selectPersona,
    activePersona,
    getPersona,
    retry,
  }
};

export default usePersonas;
export { usePersonas, ReactorPersonasHookResult };