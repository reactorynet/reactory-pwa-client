import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import lodash from 'lodash';

jest.mock('@reactory/client-core/api/ApiProvider', () => ({ withReactory: (component: unknown) => component }));
jest.mock('react-router', () => ({ useNavigate: () => jest.fn() }));

import MaterialListWidget from './MaterialListWidget';

const reactory = {
  getComponent: () => ({ getDefaultRegistry: () => ({}) }),
  utils: { lodash, template: lodash.template },
  i18n: { t: (text: string) => text },
  log: jest.fn(),
};

const list = (formData: unknown, onChange: jest.Mock, options: Record<string, unknown> = {}) => (
  // @ts-ignore the composed component has no public prop types
  <MaterialListWidget
    reactory={reactory}
    formData={formData}
    schema={{ type: 'array', title: 'Items' }}
    uiSchema={{ 'ui:options': { primaryText: '${item.name}', secondaryText: '', emptyListItemText: 'Nothing', ...options } }}
    idSchema={{ $id: 'root_items' }}
    formContext={{}}
    onChange={onChange}
  />
);

describe('MaterialListWidget', () => {
  it('shows rows that arrive after it is mounted, and never reports its empty start', () => {
    const onChange = jest.fn();
    const { rerender } = render(list(undefined, onChange));
    expect(screen.getByText('Nothing')).toBeInTheDocument();
    rerender(list([{ id: '1', name: 'First' }], onChange));
    expect(screen.getByText('First')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('links an item only to a web address', () => {
    const rows = [
      { id: '1', name: 'Safe', url: 'https://example.com/1' },
      { id: '2', name: 'Script', url: 'javascript:alert(1)' },
      { id: '3', name: 'None' },
    ];
    render(list(rows, jest.fn(), { href: '${item.url || ""}' }));
    expect(screen.getByRole('link', { name: 'Safe' })).toHaveAttribute('href', 'https://example.com/1');
    expect(screen.getByRole('link', { name: 'Safe' })).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });
});
