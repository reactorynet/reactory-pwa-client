import React from 'react';
import { gql, useApolloClient } from '@apollo/client';
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { ProviderModel } from '../hooks/useProviders';

export interface ThinkingPreference { enabled?: boolean; effort?: string; budgetTokens?: number; automatic?: boolean }
export const GET_THINKING = gql`query ReactorThinkingPreference($chatSessionId: String!, $providerId: String!, $modelId: String!) {
  ReactorThinkingPreference(chatSessionId: $chatSessionId, providerId: $providerId, modelId: $modelId) { enabled effort budgetTokens automatic }
  ReactorEffectiveThinking(chatSessionId: $chatSessionId, providerId: $providerId, modelId: $modelId) {
    enabled effort budgetTokens automatic source explanation
    sources { enabled effort budgetTokens automatic }
  }
}`;
export const SET_THINKING = gql`mutation ReactorSetThinkingPreference($chatSessionId: String!, $providerId: String!, $modelId: String!, $preference: ReactorThinkingPreferenceInput!) {
  ReactorSetThinkingPreference(chatSessionId: $chatSessionId, providerId: $providerId, modelId: $modelId, preference: $preference)
}`;
export interface ThinkingControlsProps {
  sessionId?: string;
  providerId?: string;
  model?: ProviderModel;
  busy?: boolean;
  metadataLoading?: boolean;
  beginOperation?: () => (() => void) | null;
  ensureSession?: () => Promise<string | null>;
  t?: (key: string, options: { defaultValue: string }) => string;
}

/** Own the identity key here too: standalone callers cannot leak drafts across conversations. */
export default function ThinkingControls(props: ThinkingControlsProps) {
  if (props.metadataLoading) {
    return <Typography role="status" aria-live="polite" variant="caption" sx={{ display: 'block', mt: 2 }}>
      {props.t?.('reactor.client.thinking.metadataLoading', { defaultValue: 'Loading thinking capabilities…' }) ?? 'Loading thinking capabilities…'}
    </Typography>;
  }
  const supported = props.model?.thinking?.supported;
  // Missing capabilities must not strand an existing exact-pair preference.
  // Unknown identities and new chats remain read-only: recovery never creates a session.
  if (supported !== true && !(props.sessionId && props.providerId && props.model?.id)) {
    const key = supported === false ? 'unsupported' : 'unknown';
    const fallback = supported === false ? 'This model does not support configurable thinking.' : 'Thinking controls are not configured for this model.';
    return <Typography variant="caption" sx={{ display: 'block', mt: 2 }}>{props.t?.(`reactor.client.thinking.${key}`, { defaultValue: fallback }) ?? fallback}</Typography>;
  }
  return <ConfiguredThinkingControls key={`${props.sessionId}:${props.providerId}:${props.model?.id}`} {...props} />;
}

function ConfiguredThinkingControls({ sessionId, providerId, model, busy, ensureSession, beginOperation, t }: ThinkingControlsProps) {
  const client = useApolloClient();
  const text = (key: string, fallback: string) => t?.(`reactor.client.thinking.${key}`, { defaultValue: fallback }) ?? fallback;
  const [preference, setPreference] = React.useState<ThinkingPreference>({});
  const [saved, setSaved] = React.useState<ThinkingPreference>({});
  const [pending, setPending] = React.useState<'loading' | 'saving' | 'creating' | null>(null);
  const operation = React.useRef(false);
  const [effective, setEffective] = React.useState<ThinkingPreference & {
    source: string; explanation?: string; sources?: Record<string, string>;
  } | null>(null);
  const [refresh, setRefresh] = React.useState(0);
  const [loaded, setLoaded] = React.useState(!sessionId);
  const [error, setError] = React.useState('');
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [notice, setNotice] = React.useState('');
  const [budgetText, setBudgetText] = React.useState('');
  const generation = React.useRef(0);
  const capability = model?.thinking ?? {};
  const resetOnly = capability.supported !== true;
  const variables = { chatSessionId: sessionId, providerId, modelId: model?.id };
  const read = async () => {
    const result = await client.query({ query: GET_THINKING, variables, fetchPolicy: 'network-only', errorPolicy: 'none' });
    if (!result.data?.ReactorEffectiveThinking?.source) {
      throw new Error(text('effectiveUnavailable', 'Effective thinking settings are unavailable. Retry after the server is updated.'));
    }
    const value = result.data.ReactorThinkingPreference ?? {};
    const clean = Object.fromEntries(['enabled', 'effort', 'budgetTokens', 'automatic']
      .filter(k => value[k] != null).map(k => [k, value[k]]));
    return { clean, effective: result.data.ReactorEffectiveThinking };
  };
  const accept = ({ clean, effective: resolved }: Awaited<ReturnType<typeof read>>) => {
    setPreference(clean); setSaved(clean); setEffective(resolved);
    setLoadFailed(false);
    setBudgetText(clean.budgetTokens == null ? '' : String(clean.budgetTokens)); setLoaded(true);
  };
  const reportLoadError = (e: Error) => {
    setLoadFailed(true);
    const conflict = /effort is not an allowed level|Saved thinking settings are no longer supported/i.test(e.message);
    setError(conflict
      ? text('savedConflict', 'Saved thinking settings are no longer supported for this model. Reset thinking settings.')
      : e.message);
  };
  React.useEffect(() => {
    const current = ++generation.current;
    setPreference({}); setSaved({}); setEffective(null); setError(''); setNotice(''); setBudgetText(''); setLoaded(false); setLoadFailed(false);
    if (sessionId && providerId && model?.id) {
      setPending('loading');
      read().then(result => { if (current === generation.current) accept(result); })
        .catch(e => { if (current === generation.current) reportLoadError(e); })
        .finally(() => { if (current === generation.current) setPending(null); });
    }
    return () => { generation.current++; };
  }, [client, sessionId, providerId, model?.id, JSON.stringify(capability), refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const operationDisabled = !!busy || pending !== null || !sessionId || !providerId || !model?.id;
  const disabled = resetOnly || operationDisabled || !loaded;
  // Only the exact-pair delete is safe when a read failed; edits remain fail-closed.
  const resetDisabled = operationDisabled || !(loaded || loadFailed);
  const invalidBudget = preference.budgetTokens !== undefined && (!Number.isSafeInteger(preference.budgetTokens)
    || preference.budgetTokens < (capability.budgetMin ?? 0) || preference.budgetTokens > (capability.budgetMax ?? Infinity)
    || (preference.budgetTokens - (capability.budgetMin ?? 0)) % (capability.budgetStep ?? 1) !== 0);
  const invalidEffort = preference.effort !== undefined && !capability.levels?.includes(preference.effort);
  const dirty = ['enabled', 'effort', 'budgetTokens', 'automatic'].some(key => preference[key as keyof ThinkingPreference] !== saved[key as keyof ThinkingPreference]);
  const change = (next: ThinkingPreference) => { setPreference(next); setNotice(''); setError(''); };
  const save = async (next: ThinkingPreference, reset = false) => {
    if ((reset ? resetDisabled : disabled) || operation.current) return;
    const release = beginOperation ? beginOperation() : () => {};
    if (!release) return;
    operation.current = true;
    const current = generation.current;
    setPending('saving'); setError(''); setNotice('');
    try {
      const result = await client.mutate({ mutation: SET_THINKING, errorPolicy: 'none', variables: { ...variables, preference: reset ? {} : next } });
      if (result.data?.ReactorSetThinkingPreference !== true) throw new Error(text('saveFailed', 'Thinking settings were not saved.'));
      if (current !== generation.current) return;
      // Never infer effective values locally. Refresh both persisted preference and provenance.
      setEffective(null); setLoaded(false);
      let resolved: Awaited<ReturnType<typeof read>>;
      try { resolved = await read(); }
      catch (e) { if (current === generation.current) reportLoadError(e as Error); return; }
      if (current !== generation.current) return;
      accept(resolved);
      setNotice(text('saved', 'Saved for this conversation. Applies to the next turn.'));
    } catch (e) { if (current === generation.current) setError((e as Error).message); }
    finally {
      release(); operation.current = false;
      if (current === generation.current) setPending(null);
    }
  };
  return <Box sx={{ mt: 2, minWidth: 0 }} aria-busy={pending !== null}>
    <Typography variant="subtitle2" sx={{ mb: 1 }}>{text('title', 'Thinking & effort')}</Typography>
    {resetOnly && <Typography variant="caption" sx={{ display: 'block', mb: 1 }}>
      {capability.supported === false
        ? text('unsupported', 'This model does not support configurable thinking.')
        : text('unknown', 'Thinking controls are not configured for this model.')}
    </Typography>}
    {!resetOnly && !sessionId && <Box sx={{ mb: 1 }}>
      <Typography variant="caption">{text('startFirst', 'Create an empty conversation to configure thinking before your first message.')}</Typography>
      <Button size="small" disabled={!!busy || pending !== null || !ensureSession} onClick={async () => {
        if (operation.current) return;
        const current = generation.current;
        operation.current = true; setPending('creating'); setError('');
        try { if (!await ensureSession?.()) throw new Error(text('sessionRequired', 'Could not create a conversation.')); }
        catch (e) { if (current === generation.current) setError((e as Error).message); }
        finally { operation.current = false; if (current === generation.current) setPending(null); }
      }}>{text('start', 'Create conversation')}</Button>
    </Box>}
    {!resetOnly && <>
    <Stack spacing={2} direction={{ xs: 'column', sm: 'row' }}>
      {capability.canDisable === true ? <TextField select size="small" label={text('enabled', 'Thinking')} disabled={disabled}
        value={preference.enabled === undefined ? 'default' : String(preference.enabled)} sx={{ minWidth: { xs: 0, sm: 170 }, flex: 1 }}
        onChange={e => change(e.target.value === 'false' ? { enabled: false } : { ...preference, enabled: e.target.value === 'default' ? undefined : true })}>
        <MenuItem value="default">{text('default', 'Use default')}</MenuItem>
        <MenuItem value="true">{text('on', 'Enabled')}</MenuItem><MenuItem value="false">{text('off', 'Disabled')}</MenuItem>
      </TextField> : <Typography variant="body2">{capability.canDisable === false ? text('alwaysEnabled', 'Thinking is always enabled for this model.') : text('enablementUnknown', 'Thinking enablement is managed by the model.')}</Typography>}
      {capability.control === 'levels' && <TextField select size="small" label={text('effort', 'Effort')} disabled={disabled || preference.enabled === false}
        value={preference.effort ?? 'default'} sx={{ minWidth: { xs: 0, sm: 190 }, flex: 1 }} onChange={e => change({ enabled: preference.enabled, effort: e.target.value === 'default' ? undefined : e.target.value })}>
        <MenuItem value="default">{text('default', 'Use default')}</MenuItem>
        {(capability.levels ?? []).map(level => <MenuItem key={level} value={level}>{level}</MenuItem>)}
        {invalidEffort && <MenuItem value={preference.effort} disabled>{preference.effort} ({text('invalid', 'no longer supported')})</MenuItem>}
      </TextField>}
      {capability.control === 'budget' && <>
        <TextField select size="small" label={text('budgetMode', 'Budget mode')} disabled={disabled || preference.enabled === false}
          value={preference.automatic ? 'auto' : preference.budgetTokens !== undefined ? 'custom' : 'default'}
          onChange={e => { setBudgetText(e.target.value === 'custom' ? String(capability.defaultBudget ?? capability.budgetMin ?? 0) : ''); change({ enabled: preference.enabled,
            ...(e.target.value === 'auto' ? { automatic: true } : e.target.value === 'custom' ? { budgetTokens: capability.defaultBudget ?? capability.budgetMin ?? 0 } : {}) }); }}>
          <MenuItem value="default">{text('default', 'Use default')}</MenuItem>
          {capability.supportsAutoBudget && <MenuItem value="auto">{text('automatic', 'Automatic')}</MenuItem>}
          <MenuItem value="custom">{text('custom', 'Custom')}</MenuItem>
        </TextField>
        {preference.budgetTokens !== undefined && <TextField size="small" type="number" label={text('budget', 'Thinking tokens')}
          disabled={disabled || preference.enabled === false} value={budgetText} error={invalidBudget}
          helperText={`${capability.budgetMin}–${capability.budgetMax}; ${text('step', 'increment')} ${capability.budgetStep ?? 1}`}
          slotProps={{ htmlInput: { min: capability.budgetMin, max: capability.budgetMax, step: capability.budgetStep ?? 1 } }}
          onChange={e => { setBudgetText(e.target.value); change({ enabled: preference.enabled, budgetTokens: e.target.value === '' ? NaN : Number(e.target.value) }); }} />}
      </>}
    </Stack>
    {capability.control === 'none' && <Typography variant="body2">{text('notAdjustable', 'This model does not expose an adjustable effort level.')}</Typography>}
    <Typography variant="caption" sx={{ display: 'block', mt: 1 }}>{text('cost', 'Higher effort may increase response time and token usage. Default inherits persona/model/provider settings; it is not the same as Automatic.')}</Typography>
    </>}
    {busy && <Typography role="status" variant="caption">{text('busy', 'Available after this turn or settings update finishes.')}</Typography>}
    {!resetOnly && invalidEffort && <Alert severity="warning">{text('invalid', 'The saved effort is no longer supported. Select a valid value or reset.')}</Alert>}
    {pending && <Typography role="status" variant="caption">{
      pending === 'loading' ? text('loading', 'Loading thinking settings…')
        : pending === 'creating' ? text('creating', 'Creating conversation…') : text('saving', 'Saving thinking settings…')
    }</Typography>}
    {effective && <Box role="status" aria-live="polite" sx={{ mt: 1, overflowWrap: 'anywhere' }}>
      <Typography variant="body2">{text('effective', 'Effective thinking')} — {text(`source.${effective.source}`, effective.source)}</Typography>
      {(['enabled', 'effort', 'budgetTokens', 'automatic'] as const).filter(field => effective[field] != null).map(field =>
        <Typography variant="caption" component="div" key={field}>
          {text(`field.${field}`, { enabled: 'Enabled', effort: 'Effort', budgetTokens: 'Thinking tokens', automatic: 'Automatic' }[field])}: {' '}
          {typeof effective[field] === 'boolean' ? (effective[field] ? text('yes', 'Yes') : text('no', 'No')) : effective[field]}
          {' — '}{text(`source.${effective.sources?.[field] || effective.source}`, effective.sources?.[field] || effective.source)}
        </Typography>)}
      {effective.explanation && <Typography variant="caption" component="div">{effective.explanation}</Typography>}
    </Box>}
    {error && <Alert severity="error" sx={{ mt: 1 }}>{error}
      {sessionId && <Button disabled={pending !== null || !!busy} onClick={() => setRefresh(n => n + 1)}>{text('retry', 'Reload thinking settings')}</Button>}
    </Alert>}
    {notice && <Typography role="status" variant="caption">{notice}</Typography>}
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mt: 1 }}>
      {!resetOnly && <Button size="small" disabled={disabled || !dirty || invalidBudget || invalidEffort} onClick={() => save(preference)}>{text('apply', 'Apply to conversation')}</Button>}
      <Button size="small" disabled={resetDisabled} onClick={() => save({}, true)}>{text('reset', 'Reset thinking settings')}</Button>
    </Stack>
  </Box>;
}
