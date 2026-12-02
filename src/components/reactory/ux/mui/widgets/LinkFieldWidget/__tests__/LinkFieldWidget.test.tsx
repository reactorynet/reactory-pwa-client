import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LinkFieldWidget from '../LinkFieldWidget';

describe('LinkFieldWidget identity', () => {
  const linkProps = {
    formData: 'Ticket',
    uiSchema: { 'ui:options': { component: 'link', format: '/support/open', showLabel: false } },
  };

  it.each([true, false])('renders without idSchema (useRouter=%s)', useRouter => {
    render(<MemoryRouter><LinkFieldWidget {...linkProps} id="cell-link"
      uiSchema={{ 'ui:options': { ...linkProps.uiSchema['ui:options'], useRouter } }}
    /></MemoryRouter>);
    expect(screen.getByRole('link')).toHaveAttribute('id', 'cell-link');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/support/open');
  });

  it('prefers the legacy idSchema over id', () => {
    render(<MemoryRouter><LinkFieldWidget {...linkProps} id="fallback" idSchema={{ $id: 'legacy' }} /></MemoryRouter>);
    expect(screen.getByRole('link')).toHaveAttribute('id', 'legacy');
  });

  it('generates unique, stable ids when neither id nor idSchema is supplied', () => {
    const contents = <MemoryRouter><LinkFieldWidget {...linkProps} /><LinkFieldWidget {...linkProps} /></MemoryRouter>;
    const { rerender } = render(contents);
    const ids = screen.getAllByRole('link').map(link => link.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    rerender(<MemoryRouter><LinkFieldWidget {...linkProps} /><LinkFieldWidget {...linkProps} /></MemoryRouter>);
    expect(screen.getAllByRole('link').map(link => link.id)).toEqual(ids);
  });

  it('renders the default button without ui:options or idSchema', () => {
    render(<MemoryRouter><LinkFieldWidget formData="Ticket" uiSchema={{}} /></MemoryRouter>);
    expect(screen.getByRole('button')).toHaveTextContent('Ticket');
  });
});
