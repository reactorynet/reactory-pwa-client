import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ArtifactStat } from '../components/ArtifactStat';
import { ArtifactTable } from '../components/ArtifactTable';
import { formatValue } from '../components/formatValue';

const rowsShown = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);
const renderTable = (props: React.ComponentProps<typeof ArtifactTable>) =>
  render(<MemoryRouter><ArtifactTable {...props} /></MemoryRouter>);

describe('formatValue', () => {
  it.each([
    [1234.5, { format: 'number' }, '1,234.5'],
    [1234.56, { format: 'integer' }, '1,235'],
    [12.5, { format: 'percent' }, '12.5%'],
    ['7', { format: 'number' }, '7'],
    [0, { format: 'number' }, '0'],
    [true, { format: 'boolean' }, 'Yes'],
    [null, { format: 'number' }, '–'],
    ['n/a', { format: 'number' }, 'n/a'],
    ['soon', { format: 'date' }, 'soon'],
    [{ a: 1 }, {}, '{"a":1}'],
  ])('%j with %j is %s', (value, options, expected) => {
    expect(formatValue(value, options as any)).toBe(expected);
  });

  it('shows an unknown currency instead of failing', () => {
    expect(formatValue(5, { format: 'currency', currency: 'nope' })).toBe('5 nope');
  });
});

describe('ArtifactTable', () => {
  const rows = [{ id: 'b', n: 2 }, { id: 'a', n: 10 }, { id: 'c', n: 1 }];

  it('makes columns from the rows when none are given', () => {
    renderTable({ rows: [{ orderId: 1, unit_price: 2 }] });
    expect(screen.getByText('Order Id')).toBeInTheDocument();
    expect(screen.getByText('Unit price')).toBeInTheDocument();
  });

  it('sorts by the value, not by its text', () => {
    renderTable({ rows, columns: [{ field: 'id' }, { field: 'n', title: 'N', format: 'number' }] });
    fireEvent.click(screen.getByText('N'));
    expect(rowsShown()).toEqual(['c', 'b', 'a']);
    fireEvent.click(screen.getByText('N'));
    expect(rowsShown()).toEqual(['a', 'b', 'c']);
  });

  it('pages, and survives fewer rows than before', () => {
    const many = Array.from({ length: 25 }, (_value, index) => ({ id: `row-${index}` }));
    const { rerender } = renderTable({ rows: many });
    fireEvent.click(screen.getByLabelText('Go to next page'));
    fireEvent.click(screen.getByLabelText('Go to next page'));
    expect(rowsShown()).toHaveLength(5);
    rerender(<MemoryRouter><ArtifactTable rows={many.slice(0, 12)} /></MemoryRouter>);
    expect(rowsShown()).toEqual(['row-10', 'row-11']);
  });

  it('links only to pages and web addresses', () => {
    renderTable({
      rows: [
        { id: 'inside', url: '/report' },
        { id: 'outside', url: 'https://example.com' },
        { id: 'script', url: 'javascript:alert(1)' },
        { id: 'other-host', url: '//example.com' },
      ],
      columns: [{ field: 'id', linkField: 'url' }],
    });
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['inside', 'outside']);
  });

  it.each([undefined, null, [], 'text'])('says that there is nothing for %p', (value) => {
    renderTable({ rows: value as any, emptyMessage: 'No orders' });
    expect(screen.getByText('No orders')).toBeInTheDocument();
  });
});

describe('ArtifactStat', () => {
  it('shows the value, its unit and the direction of the change', () => {
    render(<ArtifactStat label="Latency" value={120} unit="ms" change={-4.2} goodDirection="down" />);
    expect(screen.getByText('Latency')).toBeInTheDocument();
    expect(screen.getByText('ms')).toBeInTheDocument();
    expect(screen.getByText('▼ -4.2%')).toBeInTheDocument();
  });

  it('shows no change when there is none to show', () => {
    render(<ArtifactStat label="Orders" value={undefined} />);
    expect(screen.getByText('–')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).toBeNull();
  });
});
