import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { ReactoryApiEventNames } from '@reactory/client-core/api';
import { useRouteComponent } from '../hooks/useRouteComponent';
import { createMockReactory } from './testUtils';

const Probe: React.FC<{ reactory: any; fqn: string; timeoutMs?: number }> = ({
  reactory,
  fqn,
  timeoutMs = 400,
}) => {
  const resolution = useRouteComponent(reactory, fqn, timeoutMs);
  return (
    <div>
      <div data-testid="status">{resolution.status}</div>
      <div data-testid="has-component">{resolution.component ? 'yes' : 'no'}</div>
      <button type="button" onClick={resolution.stopWaiting}>stop</button>
      <button type="button" onClick={resolution.retry}>retry</button>
    </div>
  );
};

describe('useRouteComponent', () => {
  it('resolves immediately when the component is already registered', () => {
    const Home = () => <div>home</div>;
    const reactory = createMockReactory({
      components: { 'core.Home@1.0.0': Home },
    });

    render(<Probe reactory={reactory} fqn="core.Home@1.0.0" />);
    expect(screen.getByTestId('status').textContent).toBe('ready');
    expect(screen.getByTestId('has-component').textContent).toBe('yes');
  });

  it('times out when the FQN never registers', async () => {
    jest.useFakeTimers();
    const reactory = createMockReactory({ components: {} });
    render(<Probe reactory={reactory} fqn="core.Missing@1.0.0" timeoutMs={300} />);

    expect(screen.getByTestId('status').textContent).toBe('resolving');
    act(() => {
      jest.advanceTimersByTime(400);
    });
    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('timeout');
    });
    jest.useRealTimers();
  });

  it('becomes ready when a plugin registers the component later', async () => {
    jest.useFakeTimers();
    const reactory = createMockReactory({ components: {} });
    const Late = () => <div>late</div>;
    render(<Probe reactory={reactory} fqn="core.Late@1.0.0" timeoutMs={2000} />);

    expect(screen.getByTestId('status').textContent).toBe('resolving');
    act(() => {
      reactory.registerComponent('core.Late@1.0.0', Late);
      reactory.emit(ReactoryApiEventNames.onPluginLoaded, 'late-plugin');
      jest.advanceTimersByTime(300);
    });

    await waitFor(() => {
      expect(screen.getByTestId('status').textContent).toBe('ready');
    });
    jest.useRealTimers();
  });

  it('stopWaiting exits the resolving state', async () => {
    const reactory = createMockReactory({ components: {} });
    render(<Probe reactory={reactory} fqn="core.Slow@1.0.0" timeoutMs={8000} />);
    act(() => {
      screen.getByText('stop').click();
    });
    expect(screen.getByTestId('status').textContent).toBe('timeout');
  });

  it('records plugin errors while continuing to wait', async () => {
    jest.useFakeTimers();
    const reactory = createMockReactory({ components: {} });
    render(<Probe reactory={reactory} fqn="core.Slow@1.0.0" timeoutMs={2000} />);
    act(() => {
      reactory.emit(ReactoryApiEventNames.onPluginError, { plugin: 'broken', error: 'fail' });
      jest.advanceTimersByTime(300);
    });
    expect(screen.getByTestId('status').textContent).toBe('resolving');
    jest.useRealTimers();
  });

  describe('after a late resolution', () => {
    // ReactoryApi.getComponent wraps components registered with useReactory in a
    // new HOC on every call, so each lookup returns a different component type.
    const wrapEachLookup = (reactory: ReturnType<typeof createMockReactory>) => {
      const lookup = reactory.getComponent.getMockImplementation() as (fqn: string) => React.ComponentType | null;
      reactory.getComponent.mockImplementation((fqn: string) => {
        const Found = lookup(fqn);
        return Found ? (props: Record<string, unknown>) => <Found {...props} /> : null;
      });
    };

    let mounts = 0;
    const Page = () => {
      React.useEffect(() => {
        mounts += 1;
      }, []);
      return <div>page</div>;
    };
    const Host: React.FC<{ reactory: ReturnType<typeof createMockReactory> }> = ({ reactory }) => {
      const { component: Component } = useRouteComponent(reactory as any, 'core.Page@1.0.0', 2000);
      return Component ? <Component /> : <div>waiting</div>;
    };

    beforeEach(() => {
      mounts = 0;
      jest.useFakeTimers();
    });
    afterEach(() => jest.useRealTimers());

    const resolveLate = (reactory: ReturnType<typeof createMockReactory>) => {
      render(<Host reactory={reactory} />);
      expect(screen.getByText('waiting')).toBeInTheDocument();
      act(() => {
        reactory.registerComponent('core.Page@1.0.0', Page);
      });
      expect(screen.getByText('page')).toBeInTheDocument();
      expect(mounts).toBe(1);
    };

    it('does not remount the page when an unrelated component registers', () => {
      const reactory = createMockReactory({ components: {} });
      wrapEachLookup(reactory);
      resolveLate(reactory);

      // e.g. the profile Memberships tab registering ReactoryCreateUserMembership
      act(() => {
        reactory.registerComponent('core.ReactoryCreateUserMembership@1.0.0', () => null);
        jest.advanceTimersByTime(1000);
      });
      expect(mounts).toBe(1);
    });

    it('picks up a re-registration of the route component itself', () => {
      const reactory = createMockReactory({ components: {} });
      wrapEachLookup(reactory);
      resolveLate(reactory);

      const Replacement = () => <div>replacement</div>;
      act(() => {
        reactory.registerComponent('core.Page@1.0.0', Replacement);
      });
      expect(screen.getByText('replacement')).toBeInTheDocument();
    });
  });
});
