import { isOwnChange } from '../ownChange';

describe('isOwnChange', () => {
  const before = { serviceId: 'a', formData: { name: 'old' }, onChange: () => 1, formContext: {} };
  const typed = { name: 'new' };
  const after = { ...before, formData: { name: 'new' }, onChange: () => 2, formContext: {} };

  it('recognises an edit that comes back from the parent', () => {
    expect(isOwnChange(before, after, typed)).toBe(true);
  });

  it('lets data the parent changed itself through', () => {
    expect(isOwnChange(before, { ...after, formData: { name: 'other' } }, typed)).toBe(false);
  });

  it('lets a new input through, even together with an edit', () => {
    expect(isOwnChange(before, { ...after, serviceId: 'b' }, typed)).toBe(false);
    expect(isOwnChange(before, { ...after, filter: 'x' }, typed)).toBe(false);
  });

  it('changes nothing for a form that has reported no edit', () => {
    expect(isOwnChange(before, after, undefined)).toBe(false);
    expect(isOwnChange(null, after, typed)).toBe(false);
  });
});
