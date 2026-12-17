import { conditionHolds, dataKeysOf, resolveCaption, resolveTemplates, resolveText } from '../binding';
import { ArtifactScope } from '../types';

const scope: ArtifactScope = {
  data: { orders: [{ id: 1, total: 5 }], count: 0, name: '<reactory fqn="x"> & co', view: { show: 'chart' }, empty: '' },
  params: { id: '42' },
  query: { tab: 'open' },
  user: { firstName: 'Ada' },
  artifact: { slug: 'report', title: 'Report', version: 3 },
};

describe('resolveTemplates', () => {
  it('passes the value itself when a string is one template', () => {
    expect(resolveTemplates('${data.orders}', scope)).toBe(scope.data.orders);
    expect(resolveTemplates('${ data.orders[0].total }', scope)).toBe(5);
    expect(resolveTemplates('${data.missing}', scope)).toBeUndefined();
  });

  it('makes text of templates inside text', () => {
    expect(resolveTemplates('Order ${params.id}: ${data.count}${data.missing}', scope)).toBe('Order 42: 0');
  });

  it('reaches into objects and lists and leaves other values alone', () => {
    expect(resolveTemplates({ a: ['${query.tab}', 1, null, true] }, scope)).toEqual({ a: ['open', 1, null, true] });
  });

  // lodash and template literals would run these.
  it.each(['${alert(1)}', '${data.orders.map(x => x)}', '${this.constructor.constructor("return 1")()}'])('never runs %s', (text) => {
    (globalThis as any).alert = jest.fn();
    expect(resolveTemplates(text, scope)).toBeUndefined();
    expect((globalThis as any).alert).not.toHaveBeenCalled();
  });
});

describe('resolveText', () => {
  it('escapes values, so that data cannot add markup', () => {
    expect(resolveText('**${data.name}**', scope)).toBe('**&lt;reactory fqn="x"&gt; &amp; co**');
  });

  it('keeps the markup of the text itself', () => {
    expect(resolveText('> a < b', scope)).toBe('> a < b');
  });
});

describe('resolveCaption', () => {
  it('is text even for a number or a missing value', () => {
    expect(resolveCaption('${data.count}', scope)).toBe('0');
    expect(resolveCaption('${data.missing}', scope)).toBe('');
  });
});

describe('conditionHolds', () => {
  it.each([
    [undefined, true],
    [{ path: 'data.view.show', equals: 'chart' }, true],
    [{ path: 'data.view.show', equals: 'table' }, false],
    [{ path: 'data.view.show', notEquals: 'table' }, true],
    [{ path: 'data.missing', notEquals: 'table' }, true],
    [{ path: 'query.tab', in: ['open', 'closed'] }, true],
    [{ path: 'query.tab', in: [] }, false],
    [{ path: 'data.count', exists: true }, true],
    [{ path: 'data.empty', exists: true }, false],
    [{ path: 'data.missing', exists: false }, true],
    [{ path: 'data.orders', equals: [{ id: 1, total: 5 }] }, true],
  ])('%j is %s', (condition, expected) => {
    expect(conditionHolds(condition as any, scope)).toBe(expected);
  });
});

describe('dataKeysOf', () => {
  it('finds what a block reads and leaves out its children', () => {
    expect(dataKeysOf({
      id: 'a',
      type: 'section',
      title: '${data.title.text}',
      props: { rows: ['${data.orders}'] },
      blocks: [{ id: 'b', type: 'content', content: '${data.child}' }],
    }).sort()).toEqual(['orders', 'title']);
  });
});
