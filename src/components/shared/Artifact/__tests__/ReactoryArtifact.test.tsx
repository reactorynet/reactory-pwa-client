import React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ReactoryArtifact } from '../ReactoryArtifact';

let mockReactory: any;
let mockFormProps: any[] = [];

jest.mock('@reactory/client-core/api/ApiProvider', () => ({ useReactory: () => mockReactory }));
jest.mock('@reactory/client-core/components/shared/ContentRenderer', () => ({
  ContentRenderer: ({ content, mountComponents }: any) => <div data-testid="text" data-mounts={String(mountComponents)}>{content}</div>,
}));
jest.mock('@reactory/client-core/components/shared/StaticContent', () => ({
  ReactoryStaticContentComponent: (props: any) => <div data-testid="managed">{JSON.stringify({ slug: props.slug, propertyBag: props.propertyBag })}</div>,
}));
jest.mock('@reactory/client-core/components/reactory/ReactoryForm', () => ({
  ReactoryForm: (props: any) => {
    mockFormProps.push(props);
    return <div data-testid="form">{props.formId}</div>;
  },
}));

const Probe = ({ reactory: _reactory, ...props }: any) => <pre data-testid="probe">{JSON.stringify(props)}</pre>;
const Broken = () => { throw new Error('broken'); };

const makeArtifact = (definition: any, overrides: Record<string, unknown> = {}) => ({
  id: '1', slug: 'report', title: 'Report', description: 'About it', status: 'published', version: 2, publishedVersion: 2,
  hasUnpublishedChanges: false, preview: false, url: '/artifacts/report', canEdit: false, canPublish: false, definition, ...overrides,
});

/** Answers the artifact query, and each data source query by its operation name. */
const setup = (page: any, answers: Record<string, (variables: any) => any> = {}, roles: string[] = ['USER']) => {
  const listeners: Record<string, () => void> = {};
  const queries: { name: string; variables: any }[] = [];
  mockFormProps = [];
  mockReactory = {
    getUser: () => ({ loggedIn: { user: { id: 'u', firstName: 'Ada' } } }),
    hasRole: (required: string[]) => required.includes('*') || required.some((role) => roles.includes(role)),
    componentRegister: {
      'core.Probe@1.0.0': { component: Probe, roles: ['*'] },
      'core.Secret@1.0.0': { component: Probe, roles: ['ADMIN'] },
      'core.Broken@1.0.0': { component: Broken },
      'core.MermaidDiagram@1.0.0': { component: Probe },
    },
    getComponent: (fqn: string) => mockReactory.componentRegister[fqn]?.component ?? null,
    form: () => ({ schema: { type: 'object', required: ['name'], properties: { name: { type: 'string', title: 'Name' } } } }),
    graphqlQuery: jest.fn(async (query: string, variables: any) => {
      const name = /query (\w+)/.exec(query)[1];
      queries.push({ name, variables });
      if (name === 'ReactoryArtifact') return { data: { ReactoryArtifact: typeof page === 'function' ? page(variables) : page } };
      return answers[name](variables);
    }),
    graphqlMutation: jest.fn(async () => ({ data: { ReactoryArtifactPublish: { success: true, message: 'Published', errors: [], warnings: [] } } })),
    createNotification: jest.fn(),
    on: jest.fn((event: string, listener: () => void) => { listeners[event] = listener; }),
    off: jest.fn(),
    removeListener: jest.fn(),
    error: jest.fn(),
    warning: jest.fn(),
    i18n: { t: (key: string, options: any) => options?.defaultValue ?? key },
  };
  const ui = (
    <MemoryRouter initialEntries={['/customers/42?tab=open']}>
      <Routes><Route path="/customers/:id" element={<ReactoryArtifact slug="report" />} /></Routes>
    </MemoryRouter>
  );
  return { queries, listeners, ...render(ui) };
};

const probes = () => screen.getAllByTestId('probe').map((node) => JSON.parse(node.textContent));
const probe = (props: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id: `p${JSON.stringify(props).length}`, type: 'component', componentFqn: 'core.Probe@1.0.0', props, ...extra });

describe('ReactoryArtifact', () => {
  it('shows the title and every kind of block', async () => {
    setup(makeArtifact({
      blocks: [
        { id: 'a', type: 'content', content: 'Hello ${user.firstName}' },
        { id: 'b', type: 'content', slug: 'policy' },
        { id: 'c', type: 'form', formId: 'a.B@1.0.0' },
        { id: 'd', type: 'section', blocks: [probe({ id: '${params.id}', tab: '${query.tab}', page: '${artifact.slug}' })] },
      ],
    }));
    expect(await screen.findByRole('heading', { name: 'Report' })).toBeInTheDocument();
    expect(screen.getByTestId('text')).toHaveTextContent('Hello Ada');
    expect(screen.getByTestId('form')).toHaveTextContent('a.B@1.0.0');
    expect(probes()).toEqual([{ id: '42', tab: 'open', page: 'report' }]);
    // Without a property bag, managed content does not evaluate templates as code.
    expect(screen.getByTestId('managed')).toHaveTextContent('{"slug":"policy","propertyBag":null}');
    expect(screen.getByTestId('text')).toHaveAttribute('data-mounts', 'false');
  });

  it('says so when the page does not exist', async () => {
    setup(null);
    expect(await screen.findByText(/does not exist, or you do not have access/)).toBeInTheDocument();
  });

  it('keeps the rest of the page when one block breaks', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    setup(makeArtifact({ blocks: [{ id: 'x', type: 'component', componentFqn: 'core.Broken@1.0.0' }, probe({ ok: true })] }));
    expect(await screen.findByText('This part of the page could not be shown.')).toBeInTheDocument();
    expect(probes()).toEqual([{ ok: true }]);
  });

  it('does not mount a component that the reader may not use', async () => {
    setup(makeArtifact({ blocks: [{ id: 'x', type: 'component', componentFqn: 'core.Secret@1.0.0' }] }));
    expect(await screen.findByText('You do not have access to this part of the page.')).toBeInTheDocument();
    expect(screen.queryByTestId('probe')).toBeNull();
  });

  it('keeps script out of diagrams whatever the page asks for', async () => {
    setup(makeArtifact({ blocks: [{ id: 'x', type: 'component', componentFqn: 'core.MermaidDiagram@1.0.0', props: { securityLevel: 'loose' } }] }));
    await screen.findByTestId('probe');
    expect(probes()[0].securityLevel).toBe('strict');
  });

  it('shows shell snippets as plain text, because the renderer can run them', async () => {
    setup(makeArtifact({ blocks: [{ id: 'a', type: 'content', content: '```bash\nrm -rf /\n```' }] }));
    expect((await screen.findByTestId('text')).textContent).toBe('```text\nrm -rf /\n```');
  });

  it('shows blocks by role and condition', async () => {
    setup(makeArtifact({
      data: { view: 'chart' },
      blocks: [
        probe({ n: 1 }, { when: { path: 'data.view', equals: 'chart' } }),
        probe({ n: 22 }, { when: { path: 'data.view', equals: 'table' } }),
        probe({ n: 333 }, { roles: ['ADMIN'] }),
      ],
    }));
    await screen.findByTestId('probe');
    expect(probes()).toEqual([{ n: 1 }]);
  });

  describe('data sources', () => {
    const page = (source: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => makeArtifact({
      dataSources: [{ id: 'orders', query: 'query Orders { orders }', resultPath: 'orders', ...source }],
      blocks: [probe({ rows: '${data.orders}' }, { title: '${data.orders.length} orders' })],
      ...extra,
    });

    it('fills in the result, and shows no title before it is there', async () => {
      let answer: (value: unknown) => void;
      setup(page(), { Orders: () => new Promise((resolve) => { answer = resolve; }) });
      await screen.findByRole('heading', { name: 'Report' });
      expect(screen.queryByText(/orders$/)).toBeNull();
      await act(async () => answer({ data: { orders: [1, 2] } }));
      expect(probes()).toEqual([{ rows: [1, 2] }]);
      expect(screen.getByText('2 orders')).toBeInTheDocument();
    });

    it('offers to try again after a failure', async () => {
      const Orders = jest.fn().mockRejectedValueOnce(new Error('away')).mockResolvedValue({ data: { orders: [3] } });
      setup(page(), { Orders });
      fireEvent.click(await screen.findByText('Try again'));
      await waitFor(() => expect(probes()).toEqual([{ rows: [3] }]));
    });

    it('does not run for a reader without its role', async () => {
      const { queries } = setup(page({ roles: ['ADMIN'] }), { Orders: () => ({ data: {} }) });
      await screen.findByTestId('probe');
      expect(queries.map((query) => query.name)).toEqual(['ReactoryArtifact']);
    });

    it('waits for what it requires, then follows a bound form', async () => {
      const { queries } = setup(makeArtifact({
        dataSources: [{ id: 'orders', query: 'query Orders($r: String) { orders(r: $r) }', variables: { r: '${data.filter.region}' }, requires: ['data.filter.region'], resultPath: 'orders' }],
        blocks: [{ id: 'f', type: 'form', formId: 'a.B@1.0.0', bindTo: 'filter' }, probe({ rows: '${data.orders}' })],
      }), { Orders: ({ r }) => ({ data: { orders: [r] } }) });
      expect(await screen.findByText('Make a selection to see this part of the page.')).toBeInTheDocument();
      const { onChange } = mockFormProps[0];
      const rendered = mockFormProps.length;

      await act(async () => onChange({ region: 'EU' }));
      expect(probes()).toEqual([{ rows: ['EU'] }]);
      await act(async () => onChange({ region: 'US' }));
      expect(probes()).toEqual([{ rows: ['US'] }]);
      // The same values ask for nothing new.
      await act(async () => onChange({ region: 'US' }));
      expect(queries.filter((query) => query.name === 'Orders').map((query) => query.variables.r)).toEqual(['EU', 'US']);
      // Rendering the form again would discard what someone is typing.
      expect(mockFormProps).toHaveLength(rendered);
    });

    it('ignores an answer that a later request overtook', async () => {
      const pending: Record<string, (value: unknown) => void> = {};
      setup(makeArtifact({
        data: { filter: { r: 'slow' } },
        dataSources: [{ id: 'orders', query: 'query Orders($r: String) { orders(r: $r) }', variables: { r: '${data.filter.r}' }, resultPath: 'orders' }],
        blocks: [{ id: 'f', type: 'form', formId: 'a.B@1.0.0', bindTo: 'filter' }, probe({ rows: '${data.orders}' })],
      }), { Orders: ({ r }) => new Promise((resolve) => { pending[r] = resolve; }) });
      await screen.findByTestId('form');
      await act(async () => mockFormProps[0].onChange({ r: 'fast' }));
      await act(async () => pending.fast({ data: { orders: ['fast'] } }));
      await act(async () => pending.slow({ data: { orders: ['slow'] } }));
      expect(probes()).toEqual([{ rows: ['fast'] }]);
    });

    it('loads again on an event', async () => {
      let count = 0;
      const { listeners } = setup(page({ refreshOn: ['order.saved'] }), { Orders: () => { count += 1; return { data: { orders: [count] } }; } });
      await screen.findByTestId('probe');
      await act(async () => listeners['order.saved']());
      expect(probes()).toEqual([{ rows: [2] }]);
    });
  });

  describe('forms', () => {
    it('checks the values before they are sent', async () => {
      setup(makeArtifact({ blocks: [{ id: 'f', type: 'form', formId: 'a.B@1.0.0' }] }));
      await screen.findByTestId('form');
      const [props] = mockFormProps;
      expect(props.mode).toBe('new');
      expect(props.onSubmit).toBeUndefined();
      let allowed: boolean;
      act(() => { allowed = props.onBeforeSubmit({}); });
      expect(allowed).toBe(false);
      expect(screen.getByRole('alert')).toHaveTextContent("'Name' is required");
      act(() => { allowed = props.onBeforeSubmit({ name: 'Ada' }); });
      expect(allowed).toBe(true);
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('updates the page only on submit when asked to', async () => {
      setup(makeArtifact({
        data: { filter: { q: 'old' } },
        blocks: [{ id: 'f', type: 'form', formId: 'a.B@1.0.0', bindTo: 'filter', bindOn: 'submit' }, probe({ q: '${data.filter.q}' })],
      }));
      await screen.findByTestId('form');
      await act(async () => mockFormProps[0].onChange({ q: 'new' }));
      expect(probes()).toEqual([{ q: 'old' }]);
      await act(async () => mockFormProps[0].onSubmit({ q: 'new' }));
      expect(probes()).toEqual([{ q: 'new' }]);
    });
  });

  describe('for an editor', () => {
    const both = ({ preview }: any) => makeArtifact({ blocks: [probe({ draft: preview })] }, {
      canEdit: true, canPublish: true, hasUnpublishedChanges: true, preview, version: preview ? 3 : 2,
    });

    it('switches between what readers see and the draft, and publishes it', async () => {
      setup(both);
      expect(await screen.findByText('Published, version 2')).toBeInTheDocument();
      expect(screen.queryByText('Publish')).toBeNull();
      fireEvent.click(screen.getByText('Show draft'));
      expect(await screen.findByText('Draft, version 3')).toBeInTheDocument();
      expect(probes()).toEqual([{ draft: true }]);
      fireEvent.click(screen.getByText('Publish'));
      await waitFor(() => expect(mockReactory.graphqlMutation).toHaveBeenCalledWith(expect.stringContaining('ReactoryArtifactPublish'), { slug: 'report' }));
      expect(await screen.findByText('Published, version 2')).toBeInTheDocument();
    });

    it('is not offered to a reader', async () => {
      setup(makeArtifact({ blocks: [probe({ a: 1 })] }));
      await screen.findByTestId('probe');
      expect(screen.queryByText(/version/)).toBeNull();
    });
  });
});
