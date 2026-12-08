import { act, renderHook } from '@testing-library/react';
import useSpeechServices from '../useSpeechServices';
jest.mock('../graphql/useGraph', () => ({ __esModule: true, default: () => mockGraph }));
const mockGraph = {
  synthesizeSpeech: jest.fn(), startVoiceSession: jest.fn(), sendVoiceMessage: jest.fn(),
};
const audio = { audioBase64: 'd2F2', format: 'wav', voice: 'ef_dora', providerId: 'local', engine: 'kokoro', language: 'es' };
const setup = (options: any = {}) => {
  let language = 'es';
  const listeners: Record<string, () => void> = {};
  const sdk: any = { getLanguage: () => language, on: jest.fn((name, listener) => { listeners[name] = listener; }), off: jest.fn(), log: jest.fn() };
  return { sdk, listeners, setLanguage: (next: string) => { language = next; listeners.onLanguageChanged?.(); }, options: { reactory: sdk, personaId: 'reactor', ...options } };
};
beforeEach(() => { jest.clearAllMocks(); mockGraph.synthesizeSpeech.mockResolvedValue(audio); });
describe('language-aware speech services', () => {
  it('lets the server select a Spanish persona voice instead of forcing af_heart', async () => {
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.synthesizeText('Hola'); });
    expect(mockGraph.synthesizeSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: 'Hola', language: 'es', personaId: 'reactor', voice: undefined }));
  });
  it('updates subsequent requests on UI change and cleans up its listener', async () => {
    const context = setup(); const { result, unmount } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.synthesizeText('Hola'); });
    act(() => context.setLanguage('fr'));
    await act(async () => { await result.current.synthesizeText('Bonjour'); });
    expect(mockGraph.synthesizeSpeech.mock.calls[1][0].language).toBe('fr');
    unmount(); expect(context.sdk.off).toHaveBeenCalledWith('onLanguageChanged', expect.any(Function));
  });
  it('uses recorded response language for historical messages after the UI changes', async () => {
    const context = setup({ language: 'de' }); const { result } = renderHook(() => useSpeechServices(context.options));
    act(() => context.setLanguage('fr'));
    await act(async () => { await result.current.synthesizeText('Guten Tag'); });
    expect(mockGraph.synthesizeSpeech.mock.calls[0][0].language).toBe('de');
    await act(async () => { await result.current.synthesizeText('Hola', undefined, 1, 'es'); });
    expect(mockGraph.synthesizeSpeech.mock.calls[1][0].language).toBe('es');
  });
  it('does not cache automatic routing across potentially changed server decisions', async () => {
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.synthesizeText('Hola'); });
    await act(async () => { await result.current.synthesizeText('Hola'); });
    expect(mockGraph.synthesizeSpeech).toHaveBeenCalledTimes(2);
  });
  it('caches only fully confirmed identities and never shares cache between mounts', async () => {
    const context = setup({ voice: 'ef_dora', providerId: 'local', engine: 'kokoro' });
    const first = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await first.result.current.synthesizeText('Hola'); });
    await act(async () => { await first.result.current.synthesizeText('Hola'); });
    expect(mockGraph.synthesizeSpeech).toHaveBeenCalledTimes(1);
    first.unmount();
    const second = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await second.result.current.synthesizeText('Hola'); });
    expect(mockGraph.synthesizeSpeech).toHaveBeenCalledTimes(2);
  });
});

describe('voice turns and browser fallback language', () => {
  const installBrowser = () => {
    const synth = { cancel: jest.fn(), speak: jest.fn(), getVoices: jest.fn(() => [{ lang: 'en-US' }, { lang: 'es-ES' }]) };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: class { text: string; constructor(text: string) { this.text = text; } } });
    return synth;
  };
  afterEach(() => {
    delete (window as any).speechSynthesis;
    delete (globalThis as any).SpeechSynthesisUtterance;
  });
  it('keeps already playing browser audio unchanged when UI language changes', async () => {
    const synth = installBrowser();
    mockGraph.synthesizeSpeech.mockResolvedValue(null);
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    let playback: Promise<void>;
    await act(async () => { playback = result.current.speakText('Hola', undefined, 1, null); await Promise.resolve(); await Promise.resolve(); });
    expect(synth.speak.mock.calls[0][0]).toMatchObject({ lang: 'es', voice: { lang: 'es-ES' } });
    const cancelCount = synth.cancel.mock.calls.length;
    act(() => context.setLanguage('fr'));
    expect(synth.cancel).toHaveBeenCalledTimes(cancelCount);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(synth.speak.mock.calls[0][0].lang).toBe('es');
    await act(async () => { synth.speak.mock.calls[0][0].onend(); await playback; });
  });
  it('does not use an English browser voice when no requested-language voice exists', async () => {
    const synth = installBrowser(); synth.getVoices.mockReturnValue([{ lang: 'en-US' }]);
    mockGraph.synthesizeSpeech.mockResolvedValue(null);
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.speakText('Hola'); });
    expect(synth.speak).not.toHaveBeenCalled();
    expect(result.current.state.error).toContain('No browser voice supports es');
  });
  it('re-resolves subsequent voice turns instead of pinning a previous session voice', async () => {
    const context = setup();
    mockGraph.startVoiceSession.mockResolvedValue({ __typename: 'ReactorVoiceSession', chatSessionId: 'session', personaId: 'reactor', voice: 'af_heart', language: 'en', ttsEnabled: true, sttEnabled: true });
    mockGraph.sendVoiceMessage.mockResolvedValue({ __typename: 'ReactorVoiceChatMessage', content: 'Bonjour', language: 'fr', voice: 'fr_voice', engine: 'kokoro', providerId: 'local' });
    const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.startVoiceSession('reactor', 'session'); });
    act(() => context.setLanguage('fr'));
    const onResponse = jest.fn();
    await act(async () => { await result.current.sendVoiceMessage(new Blob([]), onResponse); });
    expect(mockGraph.sendVoiceMessage).toHaveBeenCalledWith(expect.any(Blob), expect.objectContaining({ language: 'fr', voice: undefined }));
    expect(onResponse).toHaveBeenCalledWith('Bonjour', undefined, expect.objectContaining({ language: 'fr', voice: 'fr_voice' }));
  });
});

describe('review language regressions', () => {
  it('resolves null GraphQL languages using current UI language for synthesis', async () => {
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.synthesizeText('Hola', undefined, 1, null); });
    expect(mockGraph.synthesizeSpeech).toHaveBeenCalledWith(expect.objectContaining({ language: 'es' }));
  });
  it('retains explicitly requested session voice and honors hook language/provider/engine', async () => {
    const context = setup({ language: 'de', providerId: 'local', engine: 'other' });
    mockGraph.startVoiceSession.mockResolvedValue({ __typename: 'ReactorVoiceSession', chatSessionId: 's', personaId: 'reactor', voice: 'resolved', ttsEnabled: true, sttEnabled: true });
    mockGraph.sendVoiceMessage.mockResolvedValue({ __typename: 'ReactorVoiceChatMessage', content: 'Hallo', speechError: 'Engine unavailable' });
    const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.startVoiceSession('reactor', 's', 'explicit'); });
    expect(mockGraph.startVoiceSession).toHaveBeenCalledWith(expect.objectContaining({ voice: 'explicit', language: 'de', providerId: 'local', engine: 'other' }));
    await act(async () => { await result.current.sendVoiceMessage(new Blob([])); });
    expect(mockGraph.sendVoiceMessage).toHaveBeenCalledWith(expect.any(Blob), expect.objectContaining({ voice: 'explicit', language: 'de', providerId: 'local', engine: 'other' }));
    expect(result.current.state.error).toBe('Engine unavailable');
  });
  it('surfaces unavailable speech on session start', async () => {
    const context = setup();
    mockGraph.startVoiceSession.mockResolvedValue({ __typename: 'ReactorVoiceSession', chatSessionId: 's', personaId: 'reactor', ttsEnabled: true, sttEnabled: true, speechAvailable: false });
    const { result } = renderHook(() => useSpeechServices(context.options));
    await act(async () => { await result.current.startVoiceSession('reactor', 's'); });
    expect(result.current.state.error).toContain('No compatible server speech');
  });
});

it('settles awaited server playback when stopped, instead of leaving a voice turn hung', async () => {
  const original = globalThis.Audio;
  const pause = jest.fn();
  Object.defineProperty(globalThis, 'Audio', { configurable: true, value: class { pause = pause; play = async () => {}; } });
  try {
    const context = setup(); const { result } = renderHook(() => useSpeechServices(context.options));
    let done: Promise<void>;
    await act(async () => { done = result.current.playAudio('d2F2'); await Promise.resolve(); });
    await act(async () => { result.current.stopPlayback(); await done; });
    expect(pause).toHaveBeenCalled();
    expect(result.current.state.playing).toBe(false);
  } finally { Object.defineProperty(globalThis, 'Audio', { configurable: true, value: original }); }
});

it('falls back to browser speech for null legacy language and waits for voiceschanged', async () => {
  const events = new EventTarget();
  let voices: SpeechSynthesisVoice[] = [];
  const synth = { cancel: jest.fn(), speak: jest.fn(), getVoices: () => voices,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) };
  const previousSynth = Object.getOwnPropertyDescriptor(window, 'speechSynthesis');
  const previousUtterance = Object.getOwnPropertyDescriptor(globalThis, 'SpeechSynthesisUtterance');
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: class { text: string; constructor(text: string) { this.text = text; } } });
  try {
    mockGraph.synthesizeSpeech.mockResolvedValue(null);
    const context = setup(); const { result, unmount } = renderHook(() => useSpeechServices(context.options));
    let done: Promise<void>;
    await act(async () => { done = result.current.speakText('Hola', undefined, 1, null); await Promise.resolve(); await Promise.resolve(); });
    expect(synth.speak).not.toHaveBeenCalled();
    await act(async () => { voices = [{ lang: 'es_MX', default: true } as SpeechSynthesisVoice]; events.dispatchEvent(new Event('voiceschanged')); await Promise.resolve(); });
    expect(synth.speak.mock.calls[0][0]).toMatchObject({ lang: 'es', voice: { lang: 'es_MX' } });
    await act(async () => { synth.speak.mock.calls[0][0].onend(); await done; });
    unmount();
  } finally {
    if (previousSynth) Object.defineProperty(window, 'speechSynthesis', previousSynth); else delete (window as any).speechSynthesis;
    if (previousUtterance) Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', previousUtterance); else delete (globalThis as any).SpeechSynthesisUtterance;
  }
});
