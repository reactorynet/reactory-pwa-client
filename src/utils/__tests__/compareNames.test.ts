import { compareNames, sortByName } from '../compareNames';

describe('compareNames', () => {
  it('orders numbered names naturally', () => {
    expect(['beta-10', 'beta-2', 'beta-1'].sort(compareNames)).toEqual(['beta-1', 'beta-2', 'beta-10']);
  });

  it('ignores case when names differ by more than case', () => {
    expect(['zebra', 'Alpha', 'middle'].sort(compareNames)).toEqual(['Alpha', 'middle', 'zebra']);
  });

  it('gives names that differ only by case or accent a fixed order', () => {
    expect(['readme.md', 'README.md'].sort(compareNames)).toEqual(['README.md', 'readme.md']);
    expect(['README.md', 'readme.md'].sort(compareNames)).toEqual(['README.md', 'readme.md']);
    expect(['résumé', 'resume'].sort(compareNames)).toEqual(['resume', 'résumé']);
  });

  it('treats a missing name as empty', () => {
    expect(compareNames(undefined, 'a')).toBeLessThan(0);
  });
});

describe('sortByName', () => {
  it('returns a sorted copy without changing the input', () => {
    const input = [{ name: 'b' }, { name: 'a' }];
    expect(sortByName(input)).toEqual([{ name: 'a' }, { name: 'b' }]);
    expect(input).toEqual([{ name: 'b' }, { name: 'a' }]);
  });
});
