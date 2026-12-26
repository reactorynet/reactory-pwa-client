import React from 'react';
import { createRoot } from 'react-dom/client';
import { ApolloClient, ApolloLink, ApolloProvider, InMemoryCache, Observable } from '@apollo/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import ThinkingControls from '../../src/components/shared/ReactorChat/components/ThinkingControls';

let preference: any = {};
const client = new ApolloClient({ cache: new InMemoryCache(), link: new ApolloLink(operation => new Observable(observer => {
  const write = operation.operationName === 'ReactorSetThinkingPreference';
  if (write) preference = operation.variables.preference;
  observer.next({ data: write ? { ReactorSetThinkingPreference: true } : {
    ReactorThinkingPreference: preference,
    ReactorEffectiveThinking: { source: Object.keys(preference).length ? 'conversation' : 'persona', enabled: preference.enabled ?? true,
      effort: preference.effort ?? 'high', budgetTokens: null, automatic: null, sources: null, explanation: 'Inherited unless overridden for this conversation.' },
  } }); observer.complete();
})) });
const model: any = { id: 'm', name: 'Model', thinking: { supported: true, canDisable: true, control: 'levels', levels: ['low', 'high'] } };
createRoot(document.getElementById('root')!).render(<ThemeProvider theme={createTheme()}><CssBaseline />
  <ApolloProvider client={client}><main style={{ padding: 16 }}><h1>Thinking controls verification</h1>
    <ThinkingControls model={model} providerId="p" sessionId="s" />
  </main></ApolloProvider>
</ThemeProvider>);
