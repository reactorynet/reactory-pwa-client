import React from 'react';
import { gql, useApolloClient } from '@apollo/client';
import { Alert, Box, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import type { ProviderModel } from '../hooks/useProviders';

export interface ThinkingPreference { enabled?: boolean; effort?: string; budgetTokens?: number; automatic?: boolean }
export const GET_THINKING = gql`query ReactorThinkingPreference($chatSessionId: String!, $providerId: String!, $modelId: String!) {
  ReactorThinkingPreference(chatSessionId: $chatSessionId, providerId: $providerId, modelId: $modelId) { enabled effort budgetTokens automatic }
}`;
export const SET_THINKING = gql`mutation ReactorSetThinkingPreference($chatSessionId: String!, $providerId: String!, $modelId: String!, $preference: ReactorThinkingPreferenceInput!) {
  ReactorSetThinkingPreference(chatSessionId: $chatSessionId, providerId: $providerId, modelId: $modelId, preference: $preference)
}`;
export interface ThinkingControlsProps {
  sessionId?: string;
  providerId?: string;
  model?: ProviderModel;
  busy?: boolean;
  ensureSession?: () => Promise<string | null>;
  t?: (key: string, options: { defaultValue: string }) => string;
}

/** Keyed by session/provider/model by the caller, so drafts never leak across conversations. */
export default function ThinkingControls(props: ThinkingControlsProps) {
  const supported = props.model?.thinking?.supported;
  if (supported !== true) {
    const key = supported === false ? 'unsupported' : 'unknown';
    const fallback = supported === false ? 'This model does not support configurable thinking.' : 'Thinking controls are not configured for this model.';
    return <Typography variant="caption" sx={{ display: 'block', mt: 2 }}>{props.t?.(`reactor.client.thinking.${key}`, { defaultValue: fallback }) ?? fallback}</Typography>;
  }
  return <ConfiguredThinkingControls {...props} />;
}

function ConfiguredThinkingControls({ sessionId, providerId, model, busy, ensureSession, t }: ThinkingControlsProps) {
  const client = useApolloClient();
  const text = (key: string, fallback: string) => t?.(`reactor.client.thinking.${key}`, { defaultValue: fallback }) ?? fallback;
  const [preference, setPreference] = React.useState<ThinkingPreference>({});
  const [saved, setSaved] = React.useState<ThinkingPreference>({});
  const [pending, setPending] = React.useState(false);
  const [loaded, setLoaded] = React.useState(!sessionId);
  const [error, setError] = React.useState('');
  const [notice, setNotice] = React.useState('');
  const [budgetText, setBudgetText] = React.useState('');
  const generation = React.useRef(0);
  const capability = model?.thinking;
  const variables = { chatSessionId: sessionId, providerId, modelId: model?.id };
  React.useEffect(() => {
    const current = ++generation.current;
    setPreference({}); setSaved({}); setError(''); setNotice(''); setBudgetText(''); setPending(false); setLoaded(!sessionId);
    if (!sessionId || !providerId || !model?.id || capability?.supported !== true) return;
    setPending(true);
    client.query({ query: GET_THINKING, variables, fetchPolicy: 'network-only' }).then(result => {
      if (current !== generation.current) return;
      const value = result.data?.ReactorThinkingPreference ?? {};
      const clean = Object.fromEntries(['enabled', 'effort', 'budgetTokens', 'automatic'].filter(k => value[k] != null).map(k => [k, value[k]]));
      setPreference(clean); setSaved(clean); setBudgetText(clean.budgetTokens == null ? '' : String(clean.budgetTokens)); setLoaded(true);
    }).catch(e => { if (current === generation.current) setError(e.message); })
      .finally(() => { if (current === generation.current) setPending(false); });
    return () => { generation.current++; };
  }, [client, sessionId, providerId, model?.id, capability?.supported]); // eslint-disable-line react-hooks/exhaustive-deps

  const unsupported = capability?.supported === false;
  if (capability?.supported !== true) return <Typography variant="caption" sx={{ display: 'block', mt: 2 }}>
    {unsupported ? text('unsupported', 'This model does not support configurable thinking.') : text('unknown', 'Thinking controls are not configured for this model.')}
  </Typography>;

  const disabled = !!busy || pending || !loaded || !sessionId;
  const invalidBudget = preference.budgetTokens !== undefined && (!Number.isSafeInteger(preference.budgetTokens)
    || preference.budgetTokens < (capability.budgetMin ?? 0) || preference.budgetTokens > (capability.budgetMax ?? Infinity)
    || (preference.budgetTokens - (capability.budgetMin ?? 0)) % (capability.budgetStep ?? 1) !== 0);
  const invalidEffort = preference.effort !== undefined && !capability.levels?.includes(preference.effort);
  const dirty = ['enabled', 'effort', 'budgetTokens', 'automatic'].some(key => preference[key as keyof ThinkingPreference] !== saved[key as keyof ThinkingPreference]);
  const change = (next: ThinkingPreference) => { setPreference(next); setNotice(''); setError(''); };
  const save = async (next: ThinkingPreference) => {
    if (disabled) return;
    const current = generation.current;
    setPending(true); setError('');
    try {
      const id = sessionId;
      if (!id) throw new Error(text('sessionRequired', 'Start a conversation before saving thinking settings.'));
      // An initialized session can remount this component; the captured IDs still name the intended conversation.
      const result = await client.mutate({ mutation: SET_THINKING, variables: { ...variables, chatSessionId: id, preference: next } });
      if (!result.data?.ReactorSetThinkingPreference) throw new Error(text('saveFailed', 'Thinking settings were not saved.'));
      if (current !== generation.current) return;
      setPreference(next); setSaved(next); setBudgetText(next.budgetTokens == null ? '' : String(next.budgetTokens));
      setNotice(text('saved', 'Saved for this conversation. Applies to the next turn.'));
    } catch (e) { if (current === generation.current) setError((e as Error).message); }
    finally { if (current === generation.current) setPending(false); }
  };
  return <Box sx={{ mt: 2 }}>
    <Typography variant="subtitle2" sx={{ mb: 1 }}>{text('title', 'Thinking & effort')}</Typography>
    {!sessionId && <Box sx={{ mb: 1 }}>
      <Typography variant="caption">{text('startFirst', 'Create an empty conversation to configure thinking before your first message.')}</Typography>
      <Button size="small" disabled={!!busy || pending || !ensureSession} onClick={async () => {
        setPending(true); setError('');
        try { if (!await ensureSession?.()) throw new Error(text('sessionRequired', 'Could not create a conversation.')); }
        catch (e) { setError((e as Error).message); }
        finally { setPending(false); }
      }}>{text('start', 'Create conversation')}</Button>
    </Box>}
    <Stack spacing={2} direction={{ xs: 'column', sm: 'row' }}>
      {capability.canDisable === true ? <TextField select size="small" label={text('enabled', 'Thinking')} disabled={disabled}
        value={preference.enabled === undefined ? 'default' : String(preference.enabled)} sx={{ minWidth: 170 }}
        onChange={e => change(e.target.value === 'false' ? { enabled: false } : { ...preference, enabled: e.target.value === 'default' ? undefined : true })}>
        <MenuItem value="default">{text('default', 'Use default')}</MenuItem>
        <MenuItem value="true">{text('on', 'Enabled')}</MenuItem><MenuItem value="false">{text('off', 'Disabled')}</MenuItem>
      </TextField> : <Typography variant="body2">{capability.canDisable === false ? text('alwaysEnabled', 'Thinking is always enabled for this model.') : text('enablementUnknown', 'Thinking enablement is managed by the model.')}</Typography>}
      {capability.control === 'levels' && <TextField select size="small" label={text('effort', 'Effort')} disabled={disabled || preference.enabled === false}
        value={preference.effort ?? ''} sx={{ minWidth: 190 }} onChange={e => change({ enabled: preference.enabled, effort: e.target.value || undefined })}>
        <MenuItem value="">{text('default', 'Use default')}</MenuItem>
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
    {busy && <Typography role="status" variant="caption">{text('busy', 'Available after this turn finishes.')}</Typography>}
    {invalidEffort && <Alert severity="warning">{text('invalid', 'The saved effort is no longer supported. Select a valid value or reset.')}</Alert>}
    {error && <Alert severity="error" sx={{ mt: 1 }}>{error}</Alert>}
    {notice && <Typography role="status" variant="caption">{notice}</Typography>}
    <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
      <Button size="small" disabled={disabled || !dirty || invalidBudget || invalidEffort} onClick={() => save(preference)}>{pending ? text('saving', 'Saving…') : text('apply', 'Apply to conversation')}</Button>
      <Button size="small" disabled={disabled} onClick={() => save({})}>{text('reset', 'Reset thinking settings')}</Button>
    </Stack>
  </Box>;
}
