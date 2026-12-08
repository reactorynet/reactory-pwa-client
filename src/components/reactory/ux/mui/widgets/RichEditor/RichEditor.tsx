import React, { useEffect, useRef, useState } from 'react';
import { styled } from '@mui/material/styles';
import { Box } from '@mui/material';
import ReactQuill from 'react-quill-new';
// @ts-ignore - CSS imports don't have type declarations
import 'react-quill-new/dist/quill.snow.css'; // Import base styles
// @ts-ignore - CSS imports don't have type declarations
import 'react-quill-new/dist/quill.bubble.css'; // Import bubble theme
// @ts-ignore - CSS imports don't have type declarations
import 'highlight.js/styles/atom-one-dark.css'; // Syntax highlighting theme
import hljs from 'highlight.js/lib/core';
import yamlLanguage from 'highlight.js/lib/languages/yaml';
import jsonLanguage from 'highlight.js/lib/languages/json';
import javascriptLanguage from 'highlight.js/lib/languages/javascript';
import typescriptLanguage from 'highlight.js/lib/languages/typescript';
import javaLanguage from 'highlight.js/lib/languages/java';
import csharpLanguage from 'highlight.js/lib/languages/csharp';
import pythonLanguage from 'highlight.js/lib/languages/python';
import sqlLanguage from 'highlight.js/lib/languages/sql';
import graphqlLanguage from 'highlight.js/lib/languages/graphql';
import { useReactory } from '@reactory/client-core/api';

// ── hljs setup ────────────────────────────────────────────────────────────────
hljs.registerLanguage('yaml', yamlLanguage);
hljs.registerLanguage('json', jsonLanguage);
hljs.registerLanguage('javascript', javascriptLanguage);
hljs.registerLanguage('typescript', typescriptLanguage);
hljs.registerLanguage('java', javaLanguage);
hljs.registerLanguage('csharp', csharpLanguage);
hljs.registerLanguage('python', pythonLanguage);
hljs.registerLanguage('sql', sqlLanguage);
hljs.registerLanguage('graphql', graphqlLanguage);

// Quill 2 highlights a code block with the grammar its data-language names,
// and only when that key is listed here. A code-mode format with no entry
// (console, grpc, code) renders as plain text.
const CODE_LANGUAGES = [
  { key: 'plain', label: 'Plain' },
  { key: 'yaml', label: 'YAML' },
  { key: 'json', label: 'JSON' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'typescript', label: 'TypeScript' },
  { key: 'java', label: 'Java' },
  { key: 'csharp', label: 'C#' },
  { key: 'python', label: 'Python' },
  { key: 'sql', label: 'SQL' },
  { key: 'graphql', label: 'GraphQL' },
];

function codeLanguageFor(format: string): string {
  return CODE_LANGUAGES.some(({ key }) => key === format) ? format : 'plain';
}

// Quill merges `languages` into its default list index by index, so the
// defaults past our last entry (php, ruby) stay enabled, and hljs throws on a
// grammar it has not registered. Render those as plain text instead.
const quillHljs = {
  versionString: hljs.versionString,
  highlight: (code: string, options: { language: string }) =>
    hljs.getLanguage(options.language)
      ? hljs.highlight(code, options)
      : { value: escapeHtml(code) },
};

// Quill 2 reads `hljs` from the module options; the Quill 1 `highlight`
// option is ignored and window.hljs is only read when Quill first loads.
const SYNTAX_MODULE = { hljs: quillHljs, languages: CODE_LANGUAGES };
// ─────────────────────────────────────────────────────────────────────────────

const PREFIX = 'RichTextEditor';

const classes = {
  editorContainer: `${PREFIX}-editorContainer`,
  editor: `${PREFIX}-editor`
};

const StyledEditorContainer = styled(Box)(({ theme }) => { 
  const { palette } = theme;
  const { mode } = palette;
  const isLight = mode === 'light';
  const isDark = mode === 'dark';

  const backgroundImageBlur = isLight ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)';

  return {
    [`&.${classes.editorContainer}`]: {
      border: '1px solid #ccc',
      borderRadius: theme.shape.borderRadius,
      overflow: 'hidden',
      boxShadow: theme.shadows[1],
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
      // Flex column so the toolbar keeps its natural height and the editor
      // container takes all remaining height and scrolls its content.
      display: 'flex',
      flexDirection: 'column',
      // width:0 + minWidth:100% is a reliable CSS trick for preventing
      // content from expanding parent table cells (table-layout:auto).
      // width:0 tells the table algorithm this element's preferred width is 0;
      // minWidth:100% then fills the allocated cell width after layout.
      width: 0,
      minWidth: '100%',
      maxWidth: '100%',
      // Optional: add a subtle backdrop blur effect for a more modern look.
      // Note: this may impact performance on large editors or low-end devices.
      backdropFilter: `blur(4px)`,
      backgroundImage: `linear-gradient(${backgroundImageBlur}, ${backgroundImageBlur})`,
    },

    [`& .${classes.editor}`]: {
      minHeight: '200px',
      minWidth: 0,
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      fontFamily: theme.typography?.fontFamily || 'inherit',
      marginTop: theme.spacing(2),
      zIndex: 1,
      overflow: 'hidden',
      // Quill renders a sibling .ql-toolbar + .ql-container inside this div.
      // Make both fill height correctly.
      '& > .ql-toolbar': { flexShrink: 0 },
      '& > .ql-container': { flex: 1, minHeight: 0, minWidth: 0 },
    },

    // Quill toolbar styling
    '& .ql-toolbar': {
      backgroundColor: theme.palette.background.paper,
      borderBottom: `1px solid ${theme.palette.divider}`,
      color: theme.palette.text.primary,
      borderTop: 'none',
      borderLeft: 'none',
      borderRight: 'none',
    },

    // Toolbar button icons
    '& .ql-toolbar .ql-stroke': { 
      stroke: theme.palette.text.primary,
    },
    '& .ql-toolbar .ql-fill': { 
      fill: theme.palette.text.primary,
    },
    '& .ql-toolbar button:hover .ql-stroke': {
      stroke: theme.palette.primary.main,
    },
    '& .ql-toolbar button:hover .ql-fill': {
      fill: theme.palette.primary.main,
    },
    '& .ql-toolbar button.ql-active .ql-stroke': {
      stroke: theme.palette.primary.main,
    },
    '& .ql-toolbar button.ql-active .ql-fill': {
      fill: theme.palette.primary.main,
    },

    // Toolbar picker labels
    '& .ql-toolbar .ql-picker-label': { 
      color: theme.palette.text.primary,
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: theme.shape.borderRadius,
    },
    '& .ql-toolbar .ql-picker-label:hover': {
      color: theme.palette.primary.main,
    },

    // Picker options dropdown
    '& .ql-toolbar .ql-picker-options': {
      backgroundColor: theme.palette.background.paper,
      border: `1px solid ${theme.palette.divider}`,
      borderRadius: theme.shape.borderRadius,
      boxShadow: theme.shadows[2],
    },
    '& .ql-toolbar .ql-picker-item': {
      color: theme.palette.text.primary,
    },
    '& .ql-toolbar .ql-picker-item:hover': {
      color: theme.palette.primary.main,
      backgroundColor: theme.palette.action.hover,
    },

    // Quill editor container
    '& .ql-container': {
      border: 'none',
      fontSize: theme.typography?.body1?.fontSize,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
      // overflow: auto on both axes so long code lines scroll within the
      // editor rather than expanding the page horizontally.
      overflow: 'auto',
    },

    // Quill editor content area
    '& .ql-editor': {
      // No fixed height — let it grow naturally inside the scrollable container.
      minHeight: '150px',
      minWidth: 0,
      backgroundColor: theme.palette.background.paper,
      color: theme.palette.text.primary,
      padding: theme.spacing(2),
      overflowX: 'auto',
    },

    // Placeholder text
    '& .ql-editor.ql-blank::before': {
      color: theme.palette.text.disabled,
      fontStyle: 'italic',
    },

    // Selected text background
    '& .ql-editor ::selection': {
      backgroundColor: theme.palette.action.selected,
    },

    // ── Code-mode (syntax-highlighted code blocks) ──────────────────────
    '& .ql-editor .ql-code-block-container': {
      backgroundColor: '#282c34',       // atom-one-dark base
      color: '#abb2bf',
      fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
      fontSize: '0.8125rem',
      lineHeight: 1.6,
      borderRadius: theme.shape.borderRadius,
      padding: theme.spacing(1.5, 2),
      whiteSpace: 'pre',
      overflowX: 'auto',
    },
    // The language comes from the widget's format, so Quill's per-block
    // language picker is not offered.
    '& .ql-editor .ql-code-block-container select.ql-ui': { display: 'none' },
    '& .ql-editor .ql-code-block-container .hljs-attr':     { color: '#e06c75' },
    '& .ql-editor .ql-code-block-container .hljs-string':   { color: '#98c379' },
    '& .ql-editor .ql-code-block-container .hljs-number':   { color: '#d19a66' },
    '& .ql-editor .ql-code-block-container .hljs-literal':  { color: '#56b6c2' },
    '& .ql-editor .ql-code-block-container .hljs-comment':  { color: '#7f848e', fontStyle: 'italic' },
    '& .ql-editor .ql-code-block-container .hljs-meta':     { color: '#c678dd' },
    '& .ql-editor .ql-code-block-container .hljs-bullet':   { color: '#e06c75' },
    '& .ql-editor .ql-code-block-container .hljs-keyword':  { color: '#c678dd' },
    '& .ql-editor .ql-code-block-container .hljs-type':     { color: '#e5c07b' },
  };
});

/** HTML-escape a string for safe insertion into a pre/code block. */
function escapeHtml(text: string): string {
  const s = typeof text === 'string' ? text : String(text ?? '');
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Coerce a formData value to a plain string suitable for code-mode display.
 * - null / undefined → empty string
 * - already a string → returned as-is
 * - object / array   → pretty-printed JSON (useful for json-format fields)
 * - anything else    → String() coercion
 */
function normalizeToString(value: any): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'object') {
    try { return JSON.stringify(value, null, 2); } catch { return String(value); }
  }
  return String(value);
}

/**
 * Wrap plain-text source code in a Quill code-block `<pre>` so it can be
 * passed as the `value` to ReactQuill and rendered with syntax highlighting.
 */
function toCodeBlockHtml(text: string, language: string): string {
  return `<pre data-language="${language}">${escapeHtml(text)}</pre>\n`;
}

/**
 * Convert raw text into a paragraph-per-line HTML fragment for Quill's native
 * block model. Used by plain-text mode: combined with monospace CSS and
 * `white-space: pre-wrap` this gives a code-editor-like experience without
 * the trailing-newline quirks of Quill code blocks.
 */
function toPlainTextHtml(text: string): string {
  if (!text) return '';
  const lines = text.split('\n');
  // Drop the trailing empty string that represents a POSIX file terminator —
  // Quill adds its own intrinsic `\n` for the last block, so leaving it in
  // would render an extra blank paragraph.
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines
    .map(line => (line === '' ? '<p><br></p>' : `<p>${escapeHtml(line)}</p>`))
    .join('');
}

const RichTextEditor = (props: any) => {
  const reactory = useReactory();

  // ── Height / sizing prop ───────────────────────────────────────────────────
  // Consumers can pass `height` or `containerHeight` to explicitly size the
  // editor box. When provided we use a flex-based layout so the toolbar keeps
  // its natural height and the Quill container fills the rest.
  const containerHeight: string | undefined =
    props.height || props.containerHeight || undefined;

  // ── Derive mode ────────────────────────────────────────────────────────────
  const format: string =
    props.format ||
    props.uiSchema?.['ui:options']?.format ||
    props.uiSchema?.['ui:options']?.mode ||
    '';
  // Plain-text mode: render content as native Quill paragraphs with a
  // monospace font + pre-wrap CSS. Preserves whitespace/indentation without
  // the code-block's trailing-newline normalisation quirks.
  const PLAIN_TEXT_FORMATS = ['text', 'markdown', 'html'];
  // Code-mode formats render as one Quill code block, highlighted when the
  // format names a language in CODE_LANGUAGES.
  const HIGHLIGHTED_CODE_FORMATS = [
    'console',
    'graphql',
    'grpc',
    'java',
    'csharp',
    'python',
    'yaml',
    'json',
    'javascript',
    'typescript',
    'sql',
    'code',
  ];
  const isPlainTextMode = PLAIN_TEXT_FORMATS.includes(format);
  const isCodeMode = HIGHLIGHTED_CODE_FORMATS.includes(format);
  const codeLanguage = codeLanguageFor(format);

  // ── State ──────────────────────────────────────────────────────────────────
  // In code / plain-text modes we maintain the raw text separately so we can
  // emit it via onChange.  The Quill `value` prop receives HTML.
  const rawTextRef = useRef<string>('');
  const [content, setContent] = useState<string | undefined>(() => {
    if (props.formData == null || props.formData === '') return undefined;
    if (isCodeMode) {
      const normalized = normalizeToString(props.formData);
      rawTextRef.current = normalized;
      return toCodeBlockHtml(normalized, codeLanguage);
    }
    if (isPlainTextMode) {
      const normalized = normalizeToString(props.formData);
      rawTextRef.current = normalized;
      return toPlainTextHtml(normalized);
    }
    return typeof props.formData === 'string' ? props.formData : undefined;
  });

  // ── Sync external formData changes ────────────────────────────────────────
  useEffect(() => {
    if (props.formData == null || props.formData === '') return;
    if (isCodeMode) {
      const normalized = normalizeToString(props.formData);
      if (normalized === rawTextRef.current) return; // no external change
      rawTextRef.current = normalized;
      setContent(toCodeBlockHtml(normalized, codeLanguage));
    } else if (isPlainTextMode) {
      const normalized = normalizeToString(props.formData);
      if (normalized === rawTextRef.current) return;
      rawTextRef.current = normalized;
      setContent(toPlainTextHtml(normalized));
    } else if (typeof props.formData === 'string' && props.formData !== content) {
      setContent(props.formData);
    }
  }, [props.formData]);

  // ── Propagate internal changes to parent ───────────────────────────────────
  useEffect(() => {
    // Code and plain-text modes emit plain-text via handleEditorChange; only
    // the rich-HTML mode propagates `content` directly.
    if (!props.onChange || isCodeMode || isPlainTextMode) return;
    if (content && content !== props.formData) {
      props.onChange(content);
    }
  }, [content]);

  // ── Change handler ─────────────────────────────────────────────────────────
  const handleEditorChange = (html: string, _delta: any, _source: any, editor: any) => {
    if (isCodeMode || isPlainTextMode) {
      // Extract the plain text from the editor's getText() to avoid needing to
      // parse the HTML.  Quill always appends a trailing '\n'; remove it.
      const text = editor.getText().replace(/\n$/, '');
      rawTextRef.current = text;
      setContent(html);
      if (props.onChange) props.onChange(text);
    } else {
      setContent(html);
    }
  };

  // ── Quill modules / formats ────────────────────────────────────────────────
  const modules = isPlainTextMode
    ? { toolbar: false as const }
    : isCodeMode
      ? {
          syntax: SYNTAX_MODULE,
          toolbar: [
            ['code-block'],
            ['clean'],
          ],
        }
      : {
          toolbar: [
            [{ header: [1, 2, false] }],
            ['bold', 'italic', 'underline', 'strike', 'blockquote'],
            [{ list: 'ordered' }, { list: 'bullet' }, { indent: '-1' }, { indent: '+1' }],
            ['link', 'image'],
            ['code-block'],
            ['clean'],
          ],
        };

  const formats = isPlainTextMode
    ? []
    : isCodeMode
      ? ['code-block', 'code-token']
      : [
          'header',
          'bold', 'italic', 'underline', 'strike', 'blockquote',
          'list', 'bullet', 'indent',
          'link', 'image',
          'code-block',
        ];

  // Plain-text mode styling: monospace + pre-wrap + tab-size. The
  // `.ql-editor p` targeting is important because Quill wraps each line in
  // a `<p>` — without pre-wrap on the paragraph itself, leading whitespace
  // would be collapsed by the browser.
  const plainTextSx = isPlainTextMode ? {
    '& .ql-editor': {
      fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
      fontSize: '0.8125rem',
      lineHeight: 1.55,
      tabSize: 2,
      whiteSpace: 'pre-wrap' as const,
    },
    '& .ql-editor p': {
      margin: 0,
      whiteSpace: 'pre-wrap' as const,
    },
  } : undefined;

  const heightSx = containerHeight ? {
    height: containerHeight,
    // Flex-column layout: toolbar is flex-shrink-0, ql-container fills rest.
    display: 'flex',
    flexDirection: 'column' as const,
    '& .ql-container': {
      flex: 1,
      minHeight: 0,
      overflow: 'auto',
    },
    '& .ql-editor': {
      height: '100%',
      minHeight: '0 !important',
      boxSizing: 'border-box' as const,
    },
  } : undefined;

  // Merge the two sx fragments when both apply.
  const combinedSx = plainTextSx && heightSx
    ? { ...heightSx, ...plainTextSx,
        '& .ql-editor': { ...(heightSx as any)['& .ql-editor'], ...plainTextSx['& .ql-editor'] } }
    : plainTextSx ?? heightSx;

  return (
    <StyledEditorContainer
      className={classes.editorContainer}
      sx={combinedSx}
    >
      <ReactQuill
        id={props?.idSchema?.$id || 'rich-editor'}
        value={content}
        onChange={handleEditorChange}
        theme="snow"
        readOnly={Boolean(props.readonly || props.readOnly)}
        placeholder={
          (isCodeMode || isPlainTextMode)
            ? undefined
            : (props?.placeholder || props?.schema?.title || props?.uiSchema?.['ui:placeholder'])
        }
        className={classes.editor}
        modules={modules}
        formats={formats}
      />
    </StyledEditorContainer>
  );
};

export default RichTextEditor;
