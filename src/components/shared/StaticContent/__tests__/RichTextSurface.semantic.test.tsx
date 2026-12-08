import React, { useState } from 'react';
import { render, fireEvent, act } from '@testing-library/react';
import { Quill } from 'react-quill-new';
import RichTextSurface from '../editor/RichTextSurface';
import { restoreSemanticSpaces } from '../editor/blots';
import { REACTORY_EMBED_CLASS } from '../editor/reactoryBlot';
import { TABLE_EMBED_CLASS } from '../editor/blots/tableBlot';

// Quill reads code block text through innerText, which jsdom does not implement.
beforeAll(() => {
  if (!Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'innerText')) {
    Object.defineProperty(HTMLElement.prototype, 'innerText', {
      configurable: true,
      get(this: HTMLElement) {
        return this.textContent;
      },
    });
  }
});

const INITIAL =
  '<p>Intro</p>' +
  '<ul><li>One item</li><li>Two</li></ul>' +
  '<ol><li>First step</li></ol>' +
  '<pre>const a = 1;\nreturn a;</pre>' +
  '<reactory reactory-component="core.Label@1.0.0" reactory-props-text="Hi" />' +
  '<table><tbody><tr><td>Cell text</td></tr></tbody></table>' +
  '<p>Outro</p>';

const renderHost = (initial: string, emitted: string[], onEditComponent?: any) => {
  const Host: React.FC = () => {
    const [value, setValue] = useState(initial);
    return (
      <RichTextSurface
        value={value}
        onChange={(html) => {
          emitted.push(html);
          setValue(html);
        }}
        onEditComponent={onEditComponent}
      />
    );
  };
  const utils = render(<Host />);
  const quill: any = Quill.find(utils.container.querySelector('.ql-container') as Element);
  return { ...utils, quill };
};

const expectSemantic = (html: string) => {
  expect(html).toContain('<ul><li>One item</li><li>Two</li></ul>');
  expect(html).toContain('<ol><li>First step</li></ol>');
  expect(html).toMatch(/<pre[^>]*>[\s\S]*const a = 1;\nreturn a;[\s\S]*<\/pre>/);
  expect(html).toContain('<reactory reactory-component="core.Label@1.0.0" reactory-props-text="Hi"');
  expect(html).toContain('<td>Cell text</td>');

  expect(html).not.toContain('data-list');
  expect(html).not.toContain('ql-ui');
  expect(html).not.toContain('ql-code-block');
  expect(html).not.toContain(REACTORY_EMBED_CLASS);
  expect(html).not.toContain(TABLE_EMBED_CLASS);
  expect(html).not.toContain('&nbsp;');
};

describe('restoreSemanticSpaces', () => {
  it.each([
    ['<p>One&nbsp;item</p>', '<p>One item</p>'],
    ['<p>a&nbsp;&nbsp;b</p>', '<p>a &nbsp;b</p>'],
    ['<p>a&nbsp;&nbsp;&nbsp;b</p>', '<p>a &nbsp;&nbsp;b</p>'],
    ['<p>plain text</p>', '<p>plain text</p>'],
  ])('%s -> %s', (input, expected) => {
    expect(restoreSemanticSpaces(input)).toBe(expected);
  });
});

describe('RichTextSurface stores semantic HTML', () => {
  it('emits lists, code blocks and embeds as semantic HTML after typing', () => {
    const emitted: string[] = [];
    const { quill } = renderHost(INITIAL, emitted);

    act(() => {
      quill.insertText(0, 'New ', 'user');
    });

    const last = emitted[emitted.length - 1];
    expect(last).toContain('<p>New Intro</p>');
    expectSemantic(last);
  });

  it('round-trips the stored HTML through a fresh editor unchanged in structure', () => {
    const first: string[] = [];
    const a = renderHost(INITIAL, first);
    act(() => {
      a.quill.insertText(0, 'New ', 'user');
    });
    const stored = first[first.length - 1];
    a.unmount();

    const second: string[] = [];
    const b = renderHost(stored, second);
    act(() => {
      b.quill.insertText(0, 'X', 'user');
    });
    const restored = second[second.length - 1];

    expectSemantic(restored);
    expect(restored.replace('<p>XNew Intro</p>', '<p>New Intro</p>')).toBe(stored);
  });

  it('emits semantic HTML when an embedded component is edited', () => {
    const emitted: string[] = [];
    let update: ((tag: string) => void) | null = null;
    const { container } = renderHost(INITIAL, emitted, (_tag: string, onUpdate: (t: string) => void) => {
      update = onUpdate;
    });

    fireEvent.click(container.querySelector(`.${REACTORY_EMBED_CLASS}`)!);
    act(() => {
      update!('<reactory reactory-component="core.Label@1.0.0" reactory-props-text="Hi" />');
    });
    expectSemantic(emitted[emitted.length - 1]);

    fireEvent.click(container.querySelector(`.${REACTORY_EMBED_CLASS}`)!);
    act(() => {
      update!('<reactory reactory-component="core.Label@1.0.0" reactory-props-text="Changed" />');
    });
    expect(emitted[emitted.length - 1]).toContain(
      '<reactory reactory-component="core.Label@1.0.0" reactory-props-text="Changed" />'
    );
  });
});
