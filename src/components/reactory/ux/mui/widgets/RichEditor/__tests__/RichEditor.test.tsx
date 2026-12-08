import React, { useState } from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { Quill } from 'react-quill-new';
import RichEditor from '../RichEditor';

jest.mock('@reactory/client-core/api', () => {
  const { createMockReactorySDK } = jest.requireActual(
    '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK'
  );
  const sdk = createMockReactorySDK();
  return { useReactory: () => sdk };
});

/**
 * Code mode runs on Quill 2's syntax module, which takes highlight.js from its
 * own options and throws while the editor is constructed when it gets none.
 * These tests mount the real editor, so a config Quill rejects fails here
 * rather than in the browser.
 */

type QuillInstance = InstanceType<typeof Quill>;
type SyntaxModule = { highlight: (blot: null, force: boolean) => void };

const YAML = 'name: reactory\ntags:\n  - one\n  - 2';
const HIGHLIGHT_WAIT = { timeout: 3000 };

const quillIn = (container: HTMLElement): QuillInstance => {
  const host = container.querySelector('.ql-container');
  if (!host) throw new Error('Quill did not mount');
  return Quill.find(host) as QuillInstance;
};

describe('RichEditor code mode', () => {
  it('mounts a yaml field as a highlighted yaml code block', async () => {
    const { container } = render(<RichEditor format="yaml" formData={YAML} />);

    expect(container.querySelector('.ql-code-block[data-language="yaml"]')).not.toBeNull();
    await waitFor(
      () => expect(container.querySelector('.ql-token.hljs-attr')).not.toBeNull(),
      HIGHLIGHT_WAIT
    );
    expect(quillIn(container).getText()).toBe(`${YAML}\n`);
  });

  it('emits the edited code as plain text', async () => {
    const onChange = jest.fn();
    const { container } = render(<RichEditor format="yaml" formData={YAML} onChange={onChange} />);

    act(() => {
      quillIn(container).insertText(0, 'version: 1\n', 'user');
    });

    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(`version: 1\n${YAML}`));
  });

  it('renders a format without a grammar as plain text', () => {
    const { container } = render(<RichEditor format="console" formData="$ yarn test" />);

    expect(container.querySelector('.ql-code-block[data-language="plain"]')).not.toBeNull();
    expect(quillIn(container).getText()).toBe('$ yarn test\n');
  });

  it('does not throw on a block language highlight.js has not loaded', () => {
    const { container } = render(<RichEditor format="yaml" formData="a: 1" />);
    const quill = quillIn(container);

    // php is one of Quill's default languages left enabled past our list.
    act(() => {
      quill.formatLine(0, 1, 'code-block', 'php');
    });

    expect(() => (quill.getModule('syntax') as SyntaxModule).highlight(null, true)).not.toThrow();
    expect(container.querySelector('.ql-code-block[data-language="php"]')?.textContent).toBe('a: 1');
  });

  it('settles when the host stores the text it emits', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const Host = () => {
      const [value, setValue] = useState(YAML);
      return <RichEditor format="yaml" formData={value} onChange={setValue} />;
    };

    try {
      const { container } = render(<Host />);
      await waitFor(
        () => expect(container.querySelector('.ql-token.hljs-attr')).not.toBeNull(),
        HIGHLIGHT_WAIT
      );

      const loopErrors = consoleError.mock.calls
        .map(args => String(args[0]))
        .filter(message => /Maximum update depth|too many re-renders/i.test(message));
      expect(loopErrors).toEqual([]);
      expect(quillIn(container).getText()).toBe(`${YAML}\n`);
    } finally {
      consoleError.mockRestore();
    }
  });
});
