/**
 * A column `component` that registers after the table builds its columns is
 * rendered through ReactoryMaterialTableWaitForRenderer, which must pick the
 * component up once it is registered (e.g. Application Users → Manage).
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { ReactoryMaterialTableWaitForRenderer } from '../MaterialTableWidget';

const Manage = ({ userId }: { userId: string }) => <button type="button">Manage {userId}</button>;

const sdkWith = (lookup: () => React.ComponentType<{ userId: string }> | null) => ({
  getComponent: jest.fn(lookup),
  // The register holds entries, not components; the renderer must not render these.
  componentRegister: { 'core.Manage@1.0.0': { component: Manage, roles: ['ADMIN'] } },
});

const renderWaiting = (reactory: ReturnType<typeof sdkWith>) =>
  render(
    <ReactoryMaterialTableWaitForRenderer
      reactory={reactory}
      componentId="core.Manage@1.0.0"
      userId="u1"
      DefaultComponent={<span>waiting</span>}
    />
  );

describe('ReactoryMaterialTableWaitForRenderer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('renders a component that is already registered', () => {
    renderWaiting(sdkWith(() => Manage));
    expect(screen.getByRole('button', { name: 'Manage u1' })).toBeInTheDocument();
  });

  it('renders the component once it registers', () => {
    let registered: React.ComponentType<{ userId: string }> | null = null;
    renderWaiting(sdkWith(() => registered));
    expect(screen.getByText('waiting')).toBeInTheDocument();

    registered = Manage;
    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(screen.getByRole('button', { name: 'Manage u1' })).toBeInTheDocument();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('keeps the placeholder and stops polling when the component never registers', () => {
    const reactory = sdkWith(() => null);
    renderWaiting(reactory);
    act(() => {
      jest.advanceTimersByTime(10000);
    });
    expect(screen.getByText('waiting')).toBeInTheDocument();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('treats a lookup that throws as not registered yet', () => {
    renderWaiting(sdkWith(() => { throw new Error('Bad component name'); }));
    expect(screen.getByText('waiting')).toBeInTheDocument();
  });
});
