import { activeChatLanguage, withUserLanguage, speechCacheKey, compatibleBrowserVoice, loadBrowserVoices, recoverAssistantMessage, shouldAutoRead } from '../language';
describe('chat language and speech identity', () => {
  it('reads the latest active language on each new turn without rewriting continuations', () => {
    let language = 'es'; const sdk = { getLanguage: () => language };
    expect(withUserLanguage(sdk, { message: 'hola' })).toMatchObject({ language: 'es' });
    language = 'fr';
    expect(withUserLanguage(sdk, { message: 'bonjour' })).toMatchObject({ language: 'fr' });
    expect(withUserLanguage(sdk, { role: 'tool', continueAfterTools: true })).not.toHaveProperty('language');
    expect(withUserLanguage(sdk, { language: 'de', message: 'hello' })).toMatchObject({ language: 'de' });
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

describe('browser and recovery regressions', () => {
  it('prefers a compatible system default, then local voice, and normalizes underscore tags', () => {
    const novelty = { lang: 'en-US', name: 'Novelty' } as SpeechSynthesisVoice;
    const local = { lang: 'en_US', localService: true } as SpeechSynthesisVoice;
    const system = { lang: 'en_GB', default: true } as SpeechSynthesisVoice;
    expect(compatibleBrowserVoice([novelty, local, system], 'en-US')).toBe(system);
    expect(compatibleBrowserVoice([novelty, local], 'en-US')).toBe(local);
    expect(compatibleBrowserVoice([{ lang: 'es_MX' } as SpeechSynthesisVoice], 'es')).toBeDefined();
  });
  it('waits for async browser voices and removes its listener', async () => {
    const events = new EventTarget();
    const voices: SpeechSynthesisVoice[] = [];
    const synth = { getVoices: () => voices, addEventListener: events.addEventListener.bind(events), removeEventListener: jest.fn(events.removeEventListener.bind(events)) };
    const pending = loadBrowserVoices(synth as any, 50);
    voices.push({ lang: 'es' } as SpeechSynthesisVoice);
    events.dispatchEvent(new Event('voiceschanged'));
    expect(await pending).toEqual(voices);
    expect(synth.removeEventListener).toHaveBeenCalledWith('voiceschanged', expect.any(Function));
  });
  it('times out cleanly when no voice list becomes available', async () => {
    const synth = { getVoices: () => [], addEventListener: jest.fn(), removeEventListener: jest.fn() };
    expect(await loadBrowserVoices(synth as any, 5)).toEqual([]);
    expect(synth.removeEventListener).toHaveBeenCalled();
  });
  it('does not report language on empty reconnect/probe messages', () => {
    for (const message of ['', '   ', undefined]) expect(withUserLanguage({ getLanguage: () => 'es' }, { message })).not.toHaveProperty('language');
  });
  it('preserves recovered language after COMPLETE loss, including legacy null values', () => {
    expect(recoverAssistantMessage({ responseLanguage: 'en' }, { content: 'Hola', responseLanguage: 'es' })).toMatchObject({ content: 'Hola', responseLanguage: 'es' });
    expect(recoverAssistantMessage({ responseLanguage: 'es' }, { content: 'Hola', responseLanguage: null }).responseLanguage).toBe('es');
  });
});

it('does not auto-read voice-mode responses a second time', () => {
  expect(shouldAutoRead(true, false, false, true)).toBe(false);
  expect(shouldAutoRead(true, false, false, false)).toBe(true);
  expect(shouldAutoRead(true, true, false, false)).toBe(false);
});
