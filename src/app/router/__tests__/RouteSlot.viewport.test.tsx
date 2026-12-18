import React from 'react';
import { act, screen } from '@testing-library/react';
import { ReactoryApiEventNames } from '@reactory/client-core/api';
import ApplicationSlot from '../ApplicationSlot';
import RouteSlot from '../RouteSlot';
import { installMatchMedia } from './matchMedia';
import { createMockReactory, renderWithRouter } from './testUtils';

const DesktopHeader = ({ title }: { title?: string }) => <div data-testid="desktop">{title || 'desktop'}</div>;
const MobileHeader = ({ title }: { title?: string }) => <div data-testid="mobile">{title || 'mobile'}</div>;
const fallback = <div data-testid="fallback">fallback</div>;

const components = {
  'core.DesktopHeader@1.0.0': DesktopHeader,
  'core.MobileHeader@1.0.0': MobileHeader,
};

describe('RouteSlot viewports', () => {
  let media: ReturnType<typeof installMatchMedia>;

  beforeEach(() => { media = installMatchMedia(1280); });
  afterEach(() => media.restore());

  it('swaps the component when the window crosses into a bound size, and back', () => {
    renderWithRouter(
      <RouteSlot
        config={{
          componentFqn: 'core.DesktopHeader@1.0.0',
          viewports: [{ sizes: ['mobile'], componentFqn: 'core.MobileHeader@1.0.0' }],
        }}
      />,
      createMockReactory({ components }),
    );
    expect(screen.getByTestId('desktop')).toBeInTheDocument();

    act(() => media.setWidth(390));
    expect(screen.getByTestId('mobile')).toBeInTheDocument();
    expect(screen.queryByTestId('desktop')).toBeNull();

    act(() => media.setWidth(1280));
    expect(screen.getByTestId('desktop')).toBeInTheDocument();
  });

  it('keeps the default header for sizes a slot does not bind', () => {
    renderWithRouter(
      <RouteSlot
        config={{ viewports: [{ sizes: ['mobile'], componentFqn: 'core.MobileHeader@1.0.0' }] }}
        fallback={fallback}
      />,
      createMockReactory({ components }),
    );
    expect(screen.getByTestId('fallback')).toBeInTheDocument();

    act(() => media.setWidth(390));
    expect(screen.getByTestId('mobile')).toBeInTheDocument();
    expect(screen.queryByTestId('fallback')).toBeNull();
  });

  it('can hide a slot on one size only', () => {
    renderWithRouter(
      <RouteSlot config={{ viewports: [{ sizes: ['mobile'], show: false }] }} fallback={fallback} />,
      createMockReactory({ components }),
    );
    expect(screen.getByTestId('fallback')).toBeInTheDocument();

    act(() => media.setWidth(390));
    expect(screen.queryByTestId('fallback')).toBeNull();
  });

  it('uses the first entry when several match', () => {
    media.setWidth(390);
    renderWithRouter(
      <RouteSlot
        config={{
          viewports: [
            { maxWidth: 400, componentFqn: 'core.MobileHeader@1.0.0', props: { title: 'first' } },
            { sizes: ['mobile'], componentFqn: 'core.MobileHeader@1.0.0', props: { title: 'second' } },
          ],
        }}
      />,
      createMockReactory({ components }),
    );
    expect(screen.getByTestId('mobile').textContent).toBe('first');
  });

  it('keeps entry positions when an earlier entry is unusable', () => {
    media.setWidth(390);
    renderWithRouter(
      <RouteSlot
        config={{
          viewports: [
            { sizes: ['phone'], componentFqn: 'core.DesktopHeader@1.0.0' },
            { sizes: ['mobile'], componentFqn: 'core.MobileHeader@1.0.0' },
          ],
        }}
      />,
      createMockReactory({ components }),
    );
    expect(screen.getByTestId('mobile')).toBeInTheDocument();
  });

  it('stops listening for size changes once unmounted', () => {
    const { unmount } = renderWithRouter(
      <RouteSlot config={{ viewports: [{ sizes: ['mobile'], show: false }] }} fallback={fallback} />,
      createMockReactory(),
    );
    expect(media.listenerCount()).toBeGreaterThan(0);
    unmount();
    expect(media.listenerCount()).toBe(0);
  });
});

describe('ApplicationSlot', () => {
  let media: ReturnType<typeof installMatchMedia>;

  beforeEach(() => { media = installMatchMedia(390); });
  afterEach(() => media.restore());

  const applicationHeader = {
    contextType: 'header',
    componentFqn: 'core.DesktopHeader@1.0.0',
    componentProps: { title: 'Wide' },
    viewports: [{ sizes: ['mobile'], componentFqn: 'core.MobileHeader@1.0.0', props: { title: 'Small' } }],
  };

  it('falls back when the application defines no header', () => {
    renderWithRouter(<ApplicationSlot slot="header" fallback={fallback} />, createMockReactory());
    expect(screen.getByTestId('fallback')).toBeInTheDocument();
  });

  it('binds the application header to the viewport and leaves the footer alone', () => {
    const reactory = createMockReactory({ components });
    reactory.$user = { navigationComponents: [applicationHeader] };
    renderWithRouter(
      <>
        <ApplicationSlot slot="header" />
        <ApplicationSlot slot="footer" fallback={fallback} />
      </>,
      reactory,
    );
    expect(screen.getByTestId('mobile').textContent).toBe('Small');
    expect(screen.getByTestId('fallback')).toBeInTheDocument();

    act(() => media.setWidth(1280));
    expect(screen.getByTestId('desktop').textContent).toBe('Wide');
  });

  it('picks up a definition that arrives with a later status', () => {
    const reactory = createMockReactory({ components });
    renderWithRouter(<ApplicationSlot slot="header" fallback={fallback} />, reactory);
    expect(screen.getByTestId('fallback')).toBeInTheDocument();

    act(() => {
      reactory.$user = { navigationComponents: [applicationHeader] };
      reactory.emit(ReactoryApiEventNames.onApiStatusUpdate, {});
    });
    expect(screen.getByTestId('mobile')).toBeInTheDocument();
  });

  it('is overridden by a route that defines its own header', () => {
    const reactory = createMockReactory({ components });
    reactory.$user = { navigationComponents: [applicationHeader] };
    renderWithRouter(
      <RouteSlot
        config={{ componentFqn: 'core.DesktopHeader@1.0.0', props: { title: 'Route' } }}
        fallback={<ApplicationSlot slot="header" />}
      />,
      reactory,
    );
    expect(screen.getByTestId('desktop').textContent).toBe('Route');
    expect(screen.queryByTestId('mobile')).toBeNull();
  });
});
