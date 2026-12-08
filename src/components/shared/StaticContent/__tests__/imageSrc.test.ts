import { toSafeImageSrc } from '../editor/dialogs/ImageInsertDialog';

describe('ImageInsertDialog toSafeImageSrc', () => {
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
    expect(toSafeImageSrc(value)).toBe(value);
  });

  it('trims surrounding whitespace', () => {
    expect(toSafeImageSrc('  https://example.com/a.png ')).toBe('https://example.com/a.png');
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
    expect(toSafeImageSrc(value)).toBeNull();
  });
});
