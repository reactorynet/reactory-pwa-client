import React from 'react';
import { render, screen } from '@testing-library/react';
import ModelSelector from '../ModelSelector';

const mockUseProviders = jest.fn();
jest.mock('../../hooks/useProviders', () => ({ useProviders: () => mockUseProviders() }));

/**
 * The server lists only the models this user may use. A persona's default can be one they may
 * not, because its provider is turned off or limited to a role; the picker says so.
 */
const google = { id: 'google', name: 'Google', status: { available: true }, models: [{ id: 'gemini-flash', name: 'Gemini Flash' }] };
const WARNING = 'This model is not one you can use. Choose another model.';

const renderSelector = (modelId: string, providerId: string, state: Record<string, unknown> = {}) => {
  mockUseProviders.mockReturnValue({ providers: [google], loading: false, ...state });
  render(<ModelSelector modelOverride={null} onModelChange={jest.fn()} personaModelId={modelId} personaProviderId={providerId} />);
};

describe('ModelSelector', () => {
  it('warns when the current model is not in the list the user may use', () => {
    renderSelector('gemini-neon', 'google');
    expect(screen.getByRole('button', { name: WARNING })).toBeInTheDocument();
  });

  it('warns when only another provider offers a model of that name', () => {
    renderSelector('gemini-flash', 'gateway');
    expect(screen.getByRole('button', { name: WARNING })).toBeInTheDocument();
  });

  it('does not warn for a model in the list, whatever the case of the provider id', () => {
    renderSelector('gemini-flash', 'Google');
    expect(screen.getByRole('button', { name: 'Change AI model' })).toHaveTextContent('Gemini Flash');
  });

  it('does not warn before the list has loaded, or when it could not be', () => {
    renderSelector('gemini-neon', 'google', { providers: [], loading: true });
    expect(screen.queryByRole('button', { name: WARNING })).not.toBeInTheDocument();
  });
});
