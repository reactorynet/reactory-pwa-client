# Header System Progress

## Status
- Phase 1: Implementation of Registry and initial headers complete.
- Phase 2: Viewport binding, menu driven site headers and footers complete.

## Checklist
- [x] Create specification
- [x] Define header registry API
- [x] Implement header resolver
- [x] Register DefaultHeader as `default`
- [x] Add Mobile Bottom Navigation header
- [x] Add minimal header
- [x] Add Storybook stories
- [x] Add tests for resolver
- [x] Bind headers and footers to viewport sizes, per route and per application
- [x] Shared menu engine (`shared/navigation`) with configurable targets
- [x] Content, commerce, tabs and mobile drawer headers
- [x] Content, commerce, minimal and bottom navigation footers
- [x] Menu entries: picture in place of the icon, `sx` style, styles per screen size
- [ ] Evaluate `featureFlags` on menus

## Notes
- Keep DefaultHeader unchanged; use registry to introduce new variants.
- Registry implemented in `HeaderRegistry.ts`.
- Resolver implemented in `HeaderResolver.tsx` and exported as `ReactoryHeader`.
- New headers: `MinimalHeader` and `MobileBottomHeader`.

