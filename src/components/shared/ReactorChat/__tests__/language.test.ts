import { activeChatLanguage, withUserLanguage, speechCacheKey, compatibleBrowserVoice } from '../language';
describe('chat language and speech identity', () => {
  it('reads the latest active language on each new turn without rewriting continuations', () => {
    let language = 'es'; const sdk = { getLanguage: () => language };
    expect(withUserLanguage(sdk, { message: 'hola' })).toMatchObject({ language: 'es' });
    language = 'fr';
    expect(withUserLanguage(sdk, { message: 'bonjour' })).toMatchObject({ language: 'fr' });
    expect(withUserLanguage(sdk, { role: 'tool', continueAfterTools: true })).not.toHaveProperty('language');
    expect(withUserLanguage(sdk, { language: 'de' })).toMatchObject({ language: 'de' });
  });
  it('canonicalizes language and safely falls back for missing SDK methods', () => {
    expect(activeChatLanguage({ getLanguage: () => 'es-mx' })).toBe('es-MX');
    expect(activeChatLanguage({})).toBe('en');
  });
  it('does not cache automatic resolution or collide across engine/language/persona/settings', () => {
    const identity = { language: 'es', providerId: 'local', engine: 'kokoro', voice: 'ef_dora', speed: 1, personaId: 'reactor' };
    expect(speechCacheKey('Hola', { language: 'es' })).toBeNull();
    const key = speechCacheKey('Hola', identity);
    for (const patch of [{ language: 'fr' }, { engine: 'other' }, { providerId: 'other' }, { voice: 'other' }, { speed: 0.8 }, { personaId: 'other' }]) {
      expect(speechCacheKey('Hola', { ...identity, ...patch })).not.toBe(key);
    }
  });
  it('only chooses language/script-compatible browser voices', () => {
    const en = { lang: 'en-US' } as SpeechSynthesisVoice, es = { lang: 'es-ES' } as SpeechSynthesisVoice;
    expect(compatibleBrowserVoice([en, es], 'es-MX')).toBe(es);
    expect(compatibleBrowserVoice([en], 'es')).toBeUndefined();
    expect(compatibleBrowserVoice([{ lang: 'zh-Hans' } as SpeechSynthesisVoice], 'zh-Hant')).toBeUndefined();
  });
});
