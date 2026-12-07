# Language-aware client — Phase 4

Dependencies: Reactor PR #95 (including Phase 3 commit d94a8d1) and speech PR #14.
Deploy speech/server schema before this client: GraphQL selections are additive but
an old schema will reject unknown fields. This is not a feature-detected rollout.

## Behaviour

- Shared GraphQL init/send helpers read the SDK's current `getLanguage()` when a
  request is made, not from a stale closure. Only new direct-user turns report UI
  language; tool continuations retain the server's per-generation language.
- Optional `languagePreference: { language, scope: response|conversation }` is
  transported unchanged for integrating clients. This phase does not add a new
  preference picker or a universal natural-language intent extractor. Server
  Phase 3 handles its bounded explicit English/Spanish commands and runtime prompt.
- SSE and ordinary assistant responses preserve `responseLanguage`. Full, earlier
  and archived history selections request it. Manual and automatic read-aloud use
  the message language; messages predating the field fall back to current UI language.
- Remove `af_heart` and first-agent-voice defaults from normal playback/voice mode.
  Requests include persona/language so the server resolves mappings and capabilities.
  Explicit recorded voice/provider/engine can still be supplied.
- Voice session responses retain resolved metadata, but a subsequent voice turn
  does not pin the prior auto-resolved voice after a language switch.
- `onLanguageChanged` invalidates the hook's routing/cache state for later requests.
  Already-playing audio is not stopped, translated or revoiced. Text conversation
  state is updated on the next user turn, not by sending a synthetic chat message.
- Browser fallback explicitly selects a language/script-compatible voice and sets
  utterance.lang. If no compatible browser voice is loaded, report unavailable
  instead of silently speaking Spanish with an English default.

## Cache

Audio is hook-local, bounded to 20 entries and invalidated on persona/session/user/
language/explicit identity changes and unmount. `clearAudioCache()` invalidates only
registered mounted caches; it does not expose shared audio data. An in-flight request
cannot populate a newer routing context's cache. Cache keys contain text, persona,
language, provider, engine, voice and speed. Automatic resolution is intentionally
uncached: requested language alone cannot prove which voice is now authorized or
available. Only a fully specified identity confirmed by response metadata is cached.

## Verification / remaining work

Hook/unit/GraphQL/schema wiring tests cover request-time language selection,
continuation isolation, historical speech, routing-cache separation, browser fallback,
voice turns and listener cleanup. Browser audio objects/HTTP are mocked; no live model,
SSE server, Python synthesis or listening-quality smoke test has been performed.

Arbitrary phrasing for persistent language changes still needs structured intent/UI
integration beyond the server's bounded commands. No agent YAML files or live voices
are changed by this client implementation. No claims of multilingual pronunciation
quality follow from compatible catalogue metadata.
