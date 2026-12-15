import { formFilterKey } from './formFilters';

describe('formFilterKey', () => {
  const variables = { 'query.search': 'filter.search', 'formContext.formData.filters.type': 'filter.type' };
  const key = (type?: string, other?: string) => formFilterKey(variables, { formData: { filters: { type }, other } });

  it('changes with a mapped value only', () => {
    expect(key('A')).not.toBe(key('B'));
    expect(key('A', 'x')).toBe(key('A', 'y'));
    expect(key(undefined)).toBe(formFilterKey(variables, {}));
  });

  it('is constant for a table with no form filters', () => {
    expect(formFilterKey({ 'query.search': 'filter.search' }, { formData: { a: 1 } })).toBe('');
    expect(formFilterKey(undefined, {})).toBe('');
  });
});
