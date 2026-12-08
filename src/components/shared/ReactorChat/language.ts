/** The SDK owns active language selection; do not infer it from chat text. */
export const activeChatLanguage = (sdk: any): string => {
  const value = sdk?.getLanguage?.() || sdk?.i18n?.language || 'en';
  try { return Intl.getCanonicalLocales(value)[0] || 'en'; } catch { return 'en'; }
};
export interface ChatLanguagePreference { language: string; scope: 'response' | 'conversation' }
export const withUserLanguage = <T extends { role?: string; continueAfterTools?: boolean; language?: string; message?: unknown }>(sdk: any, input: T): T =>
  (input.role && input.role !== 'user') || input.continueAfterTools || typeof input.message !== 'string' || !input.message.trim()
    ? input
    : { ...input, language: input.language || activeChatLanguage(sdk) };

export interface SpeechIdentity {
  language: string;
  personaId?: string;
  providerId?: string;
  engine?: string;
  voice?: string;
  speed?: number;
}
/** No automatic-resolution cache: a stable requested language is not enough to
 * establish which backend voice is currently authorized/available. */
export const speechCacheKey = (text: string, identity: SpeechIdentity): string | null =>
  identity.providerId && identity.engine && identity.voice
    ? JSON.stringify([text, identity.personaId || '', identity.language, identity.providerId, identity.engine, identity.voice, identity.speed ?? 1])
    : null;

const browserTag = (tag: string) => tag.replace(/_/g, '-');
export const compatibleBrowserVoice = (voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | undefined => {
  const target = new Intl.Locale(browserTag(language)).maximize();
  const compatible = voices.filter(voice => {
    try { const locale = new Intl.Locale(browserTag(voice.lang)).maximize(); return locale.language === target.language && locale.script === target.script; } catch { return false; }
  });
  return compatible.find(voice => voice.default) || compatible.find(voice => voice.localService) ||
    compatible.find(voice => browserTag(voice.lang).toLowerCase() === browserTag(language).toLowerCase()) || compatible[0];
};

/** Chrome may return an empty list until voiceschanged. Never choose a default
 * wrong-language voice while waiting. Always remove listener and timeout. */
export const loadBrowserVoices = (synthesis: SpeechSynthesis, timeoutMs = 1000): Promise<SpeechSynthesisVoice[]> => {
  const current = synthesis.getVoices();
  if (current.length) return Promise.resolve(current);
  return new Promise(resolve => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (voices: SpeechSynthesisVoice[]) => {
      clearTimeout(timer);
      synthesis.removeEventListener?.('voiceschanged', changed);
      resolve(voices);
    };
    const changed = () => { const voices = synthesis.getVoices(); if (voices.length) finish(voices); };
    timer = setTimeout(() => finish(synthesis.getVoices()), timeoutMs);
    synthesis.addEventListener?.('voiceschanged', changed);
    changed(); // close the race between first read and listener registration
  });
};

/** Mutation-result recovery must carry the same language metadata as SSE. */
export const recoverAssistantMessage = <T extends { responseLanguage?: string | null; thinking?: string }>(existing: T, incoming: { content?: any; thinking?: string; responseLanguage?: string | null }): T & { content: any } => ({
  ...existing, content: incoming.content,
  thinking: incoming.thinking || existing.thinking || undefined,
  responseLanguage: incoming.responseLanguage || existing.responseLanguage,
});

/** Voice mode owns response audio; text auto-read must not synthesize it again. */
export const shouldAutoRead = (enabled: boolean, streaming: boolean, loading: boolean, voiceMode: boolean): boolean =>
  enabled && !streaming && !loading && !voiceMode;
