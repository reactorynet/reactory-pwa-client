import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { template } from 'lodash';

jest.mock('@reactory/client-core/api', () => ({
  useReactory: () => ({ utils: { template, objectMapper: jest.fn() }, emit: jest.fn() }),
}));

import CardWidget from './CardWidget';

const show = (formData: unknown) =>
  render(
    <CardWidget
      formData={formData}
      schema={{ title: 'Count' }}
      idSchema={{ $id: 'root_count' }}
      uiSchema={{ 'ui:options': { title: `${formData} found`, description: 'In total', displayValue: true } }}
    />,
  );

describe('CardWidget', () => {
  // `value.indexOf` on a number or boolean threw and took the whole form down.
  it.each([[0], [7], [true], [false]])('renders the value %s', (value) => {
    show(value);
    expect(screen.getByText(`${value} found`)).toBeInTheDocument();
    expect(screen.getByText('In total')).toBeInTheDocument();
  });

  it('renders without a value', () => {
    expect(() => show(undefined)).not.toThrow();
  });
});
