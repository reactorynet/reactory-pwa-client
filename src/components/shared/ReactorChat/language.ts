/** The SDK owns active language selection; do not infer it from chat text. */
export const activeChatLanguage = (sdk: any): string => {
  const value = sdk?.getLanguage?.() || sdk?.i18n?.language || 'en';
  try { return Intl.getCanonicalLocales(value)[0] || 'en'; } catch { return 'en'; }
};
export interface ChatLanguagePreference { language: string; scope: 'response' | 'conversation' }
export const withUserLanguage = <T extends { role?: string; continueAfterTools?: boolean; language?: string }>(sdk: any, input: T): T =>
  input.role && input.role !== 'user' || input.continueAfterTools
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

export const compatibleBrowserVoice = (voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | undefined => {
  const target = new Intl.Locale(language).maximize();
  const compatible = voices.filter(voice => {
    try { const locale = new Intl.Locale(voice.lang).maximize(); return locale.language === target.language && locale.script === target.script; } catch { return false; }
  });
  return compatible.find(voice => voice.lang.toLowerCase() === language.toLowerCase()) || compatible[0];
};
