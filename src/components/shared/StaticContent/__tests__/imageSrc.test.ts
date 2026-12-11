import { isSafeImageSrc, toImageSrc } from '../editor/dialogs/ImageInsertDialog';

describe('ImageInsertDialog isSafeImageSrc', () => {
  it.each([
    'https://example.com/a.png',
    'http://example.com/a.png',
    '/images/a.png',
    'images/a.png',
    '../a.png',
    'data:image/png;base64,iVBORw0KGgo=',
    'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
    'blob:https://example.com/0b6c4e6e-1111-2222-3333-444455556666',
  ])('accepts %s', (value) => {
    expect(isSafeImageSrc(value)).toBe(true);
  });

  it('ignores surrounding whitespace', () => {
    expect(isSafeImageSrc('  https://example.com/a.png ')).toBe(true);
  });

  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    ' JavaScript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html;base64,PHNjcmlwdD48L3NjcmlwdD4=',
    'file:///etc/passwd',
  ])('rejects %j', (value) => {
    expect(isSafeImageSrc(value)).toBe(false);
  });
});

describe('ImageInsertDialog toImageSrc', () => {
  it.each([
    ['https://example.com/a.png', 'https://example.com/a.png'],
    ['  https://example.com/a.png ', 'https://example.com/a.png'],
    ['https://example.com/my image.png', 'https://example.com/my%20image.png'],
    ['https://example.com/my%20image.png', 'https://example.com/my%20image.png'],
    ['https://example.com/a.png?q=%23tag&x=1#top', 'https://example.com/a.png?q=%23tag&x=1#top'],
    ['https://example.com/100%.png', 'https://example.com/100%25.png'],
    ['https://example.com/a%25b.png', 'https://example.com/a%25b.png'],
    ['https://example.com/a%2523.png', 'https://example.com/a%2523.png'],
    ['images/"><b>x.png', 'images/%22%3E%3Cb%3Ex.png'],
    ['data:image/png;base64,iVBORw0KGgo+/=', 'data:image/png;base64,iVBORw0KGgo+/='],
  ])('%s -> %s', (value, expected) => {
    expect(toImageSrc(value)).toBe(expected);
  });

  it.each(['', 'javascript:alert(1)', 'data:text/html;base64,PHNjcmlwdD4=', 'https://example.com/\uD800.png'])('refuses %j', (value) => {
    expect(toImageSrc(value)).toBeNull();
  });
});
