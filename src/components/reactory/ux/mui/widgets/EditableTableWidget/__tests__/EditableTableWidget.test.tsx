/**
 * @jest-environment jsdom
 */
import * as React from 'react';
import { render, screen, fireEvent, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import EditableTableWidget, { toCellJsonText, fromCellJsonText } from '../EditableTableWidget';

const mapSchema = { type: 'object', title: 'Headers', additionalProperties: { type: 'string' } };

describe('JSON cell text', () => {
  it('keeps strings that would parse as JSON quoted, so they stay strings', () => {
    expect(toCellJsonText('42')).toBe('"42"');
    expect(fromCellJsonText(toCellJsonText('42'))).toBe('42');
    expect(toCellJsonText('${input.id}')).toBe('${input.id}');
    expect(fromCellJsonText('${input.id}')).toBe('${input.id}');
  });

  it('round-trips numbers, objects and empty values', () => {
    expect(fromCellJsonText(toCellJsonText(10))).toBe(10);
    expect(fromCellJsonText(toCellJsonText({ min: 1 }))).toEqual({ min: 1 });
    expect(fromCellJsonText('')).toBeUndefined();
  });
});

describe('EditableTableWidget as a map', () => {
  it('shows each key and value and emits the edited object', () => {
    const onChange = jest.fn();
    render(
      <EditableTableWidget
        schema={mapSchema}
        formData={{ 'Content-Type': 'application/json', Authorization: 'Bearer ${env.TOKEN}' }}
        onChange={onChange}
      />,
    );
    expect(screen.getByDisplayValue('Content-Type')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Bearer ${env.TOKEN}')).toBeInTheDocument();

    fireEvent.change(screen.getByDisplayValue('application/json'), { target: { value: 'text/plain' } });
    expect(onChange).toHaveBeenLastCalledWith({ 'Content-Type': 'text/plain', Authorization: 'Bearer ${env.TOKEN}' });
  });

  it('adds a row that joins the object once it has a key', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={mapSchema} formData={{}} onChange={onChange} uiSchema={{ 'ui:options': { addLabel: 'Add header' } }} />);
    expect(screen.getByText('No entries yet.')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Add header'));
    expect(onChange).toHaveBeenLastCalledWith({});

    const [keyInput, valueInput] = screen.getAllByRole('textbox');
    fireEvent.change(keyInput, { target: { value: 'X-Trace' } });
    fireEvent.change(valueInput, { target: { value: 'on' } });
    expect(onChange).toHaveBeenLastCalledWith({ 'X-Trace': 'on' });
    expect(screen.getAllByRole('textbox')).toHaveLength(2);
  });

  it('removes a row', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={mapSchema} formData={{ a: '1', b: '2' }} onChange={onChange} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    expect(onChange).toHaveBeenLastCalledWith({ b: '2' });
  });

  it('flags a repeated key and keeps the first value', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={mapSchema} formData={{ a: '1' }} onChange={onChange} />);
    fireEvent.click(screen.getByText('Add entry'));
    const keyInputs = screen.getAllByLabelText('Key');
    fireEvent.change(keyInputs[1], { target: { value: 'a' } });
    expect(onChange).toHaveBeenLastCalledWith({ a: '1' });
    expect(screen.getByText('Duplicate key: this row is ignored')).toBeInTheDocument();
  });

  it('keeps JSON values typed when the map takes any value', () => {
    const onChange = jest.fn();
    render(
      <EditableTableWidget
        schema={{ type: 'object', additionalProperties: {} }}
        formData={{ limit: 10, query: '${input.q}' }}
        onChange={onChange}
      />,
    );
    fireEvent.change(screen.getByDisplayValue('10'), { target: { value: '25' } });
    expect(onChange).toHaveBeenLastCalledWith({ limit: 25, query: '${input.q}' });
  });
});

describe('EditableTableWidget as a list of rows', () => {
  const rulesSchema = {
    type: 'array',
    title: 'Rules',
    items: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['required', 'pattern'] },
        field: { type: 'string' },
        value: {},
        message: { type: 'string' },
      },
    },
  };
  const uiSchema = {
    'ui:options': {
      layout: 'list',
      columns: [
        { field: 'type', title: 'Rule', widget: 'select', options: [{ value: 'required' }, { value: 'pattern' }] },
        { field: 'field', title: 'Value to check', widget: 'text' },
        { field: 'value', title: 'Expected', widget: 'json', visibleWhen: { field: 'type', in: ['pattern'] } },
        { field: 'message', title: 'Error message', widget: 'text' },
      ],
    },
  };
  const rules = [
    { field: '${input.email}', type: 'pattern', value: '^\\S+@\\S+$', message: 'Invalid email' },
    { field: '${input.name}', type: 'required', message: 'Name is required' },
  ];

  it('shows one card per rule and hides fields a rule does not use', () => {
    render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={jest.fn()} />);
    expect(screen.getAllByLabelText('Value to check')).toHaveLength(2);
    expect(screen.getAllByLabelText('Expected')).toHaveLength(1);
    expect(screen.getByDisplayValue('^\\S+@\\S+$')).toBeInTheDocument();
  });

  it('writes an edit into its own row and leaves the rest alone', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={onChange} />);
    fireEvent.change(screen.getByDisplayValue('Name is required'), { target: { value: 'Enter a name' } });
    expect(onChange).toHaveBeenLastCalledWith([rules[0], { ...rules[1], message: 'Enter a name' }]);
  });

  it('drops a cleared cell from its row instead of writing an empty string', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={onChange} />);
    fireEvent.change(screen.getByDisplayValue('Name is required'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith([rules[0], { field: '${input.name}', type: 'required' }]);
  });

  it('moves a row down', () => {
    const onChange = jest.fn();
    render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={onChange} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]);
    expect(onChange).toHaveBeenLastCalledWith([rules[1], rules[0]]);
  });

  it('derives table columns from the item schema when none are given', () => {
    render(
      <EditableTableWidget
        schema={{ type: 'array', items: { type: 'object', properties: { field: { type: 'string', title: 'Field' }, direction: { type: 'string', title: 'Direction', enum: ['asc', 'desc'] } } } }}
        formData={[{ field: 'createdAt', direction: 'desc' }]}
        onChange={jest.fn()}
      />,
    );
    const table = screen.getByRole('table');
    expect(within(table).getByText('Field')).toBeInTheDocument();
    expect(within(table).getByText('Direction')).toBeInTheDocument();
    expect(screen.getByDisplayValue('createdAt')).toBeInTheDocument();
  });

  it('reloads its rows when the value changes from outside', () => {
    const { rerender } = render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={jest.fn()} />);
    rerender(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={[rules[1]]} onChange={jest.fn()} />);
    expect(screen.getAllByLabelText('Value to check')).toHaveLength(1);
  });

  it('offers no editing when read only', () => {
    render(<EditableTableWidget schema={rulesSchema} uiSchema={uiSchema} formData={rules} onChange={jest.fn()} readonly />);
    expect(screen.queryByText('Add row')).not.toBeInTheDocument();
    screen.getAllByRole('button', { name: 'Remove' }).forEach((button) => expect(button).toBeDisabled());
  });
});
