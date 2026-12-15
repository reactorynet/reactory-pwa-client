jest.mock('@reactory/client-core/api/ApiProvider', () => ({ withReactory: (component: unknown) => component }));

import { formatTick, hasValues } from './LineChartWidget';

describe('LineChartWidget', () => {
  it('shows a midnight date as its UTC day and leaves categories alone', () => {
    expect(formatTick('2026-12-14T00:00:00.000Z')).toMatch(/14/);
    expect(formatTick('2026-12-14T00:00:00.000Z')).not.toMatch(/:/);
    expect(formatTick('2026-12-14T10:30:00.000Z')).toMatch(/:/);
    expect(formatTick('January')).toBe('January');
    expect(formatTick(undefined)).toBe('');
  });

  it('tells zero from not measured', () => {
    expect(hasValues([{ date: 'a', value: 0 }], ['value'])).toBe(true);
    expect(hasValues([{ date: 'a', value: null }, { date: 'b' }], ['value'])).toBe(false);
    expect(hasValues(undefined, ['value'])).toBe(false);
  });
});
