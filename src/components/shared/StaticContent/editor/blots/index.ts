import { registerReactoryBlot, toEditorHtml as reactoryToEditorHtml, toContentHtml as reactoryToContentHtml } from '../reactoryBlot';
import { registerTableBlot, tablesToEditorHtml, tablesToContentHtml } from './tableBlot';
import { registerEnhancedImageBlot } from './imageBlot';
import { registerHorizontalRuleBlot } from './hrBlot';
import { registerStyleAttributors } from './styleAttributors';

export * from './tableBlot';
export * from './imageBlot';
export * from './hrBlot';
export * from './styleAttributors';

let allRegistered = false;

/**
 * Registers all custom Blots, Embeds, and Style Attributors with Quill.
 * Safe to call repeatedly; registration happens exactly once.
 */
export const registerAllCustomBlots = (): void => {
  if (allRegistered) return;

  registerReactoryBlot();
  registerTableBlot();
  registerEnhancedImageBlot();
  registerHorizontalRuleBlot();
  registerStyleAttributors();

  allRegistered = true;
};

/**
 * Converts stored HTML (with `<reactory />`, `<table>`, etc.) into the
 * internal representation required by Quill to prevent node stripping.
 */
export const fullToEditorHtml = (html: string): string => {
  if (!html) return '';
  let processed = reactoryToEditorHtml(html);
  processed = tablesToEditorHtml(processed);
  return processed;
};

/**
 * Quill 2's getSemanticHTML writes every space in text as `&nbsp;`, so stored
 * text would never wrap. A lone one becomes a plain space; in a run the first
 * becomes a space and the rest stay non-breaking, so the run still shows.
 */
export const restoreSemanticSpaces = (html: string): string =>
  html.replace(/(?:&nbsp;)+/g, (run) => ' ' + '&nbsp;'.repeat(run.length / '&nbsp;'.length - 1));

/**
 * Converts the editor's semantic HTML (Quill's getSemanticHTML, with embeds)
 * into pristine HTML for database storage.
 */
export const fullToContentHtml = (html: string): string => {
  if (!html) return '';
  let processed = restoreSemanticSpaces(html);
  processed = tablesToContentHtml(processed);
  processed = reactoryToContentHtml(processed);
  return processed;
};
