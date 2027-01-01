/**
 * Test harness for the workflow programme explorer.
 *
 * A fake server for the two reads the explorer sends (`programmes(state, limit)`
 * and `programme(programmeId)`), a Material stub carrying only the semantics the
 * surface relies on, and a stub for the read-only designer pane
 * (`core.WorkflowInstanceInspector@1.0.0`) that records the props it was mounted
 * with - so a test can assert the inspector was opened for the child instance id
 * the package actually carries.
 *
 * The fake server mirrors the resolver's read contract faithfully where it
 * matters:
 *
 *  - `programmes()` answers whatever list the test set, **in the order given** -
 *    the explorer must render it as it came, so a mixed-owner list stays mixed.
 *  - `programme(id)` answers `null` for an id it does not know, and THROWS
 *    "This programme belongs to another user." for a programme owned by someone
 *    else - exactly what `WorkflowProgrammeService.getProgramme` ->
 *    `ReactorProgramme.ts` does. The two must not look the same on screen.
 */

import React from 'react';
import type { Programme, ProgrammePackage } from '../types';

type StubProps = { children?: React.ReactNode; [key: string]: any };

const PASS_THROUGH = [/^data-/, /^aria-/];

const DOM_PROPS = [
  'id',
  'className',
  'role',
  'type',
  'href',
  'target',
  'rel',
  'disabled',
  'onClick',
  'onChange',
  'value',
];

const domProps = (props: StubProps) => {
  const picked: StubProps = {};
  Object.keys(props).forEach((key) => {
    if (DOM_PROPS.includes(key) || PASS_THROUGH.some((pattern) => pattern.test(key))) {
      picked[key] = props[key];
    }
  });
  return picked;
};

const Box = ({ children, ...rest }: StubProps) => <div {...domProps(rest)}>{children}</div>;
const Typography = ({ children, ...rest }: StubProps) => <span {...domProps(rest)}>{children}</span>;

const Button = ({ children, onClick, disabled, ...rest }: StubProps) => (
  <button type="button" onClick={onClick} disabled={Boolean(disabled)} {...domProps(rest)}>
    {children}
  </button>
);

const IconButton = ({ children, onClick, ...rest }: StubProps) => (
  <button type="button" onClick={onClick} {...domProps(rest)}>
    {children}
  </button>
);

const Chip = ({ label, children, icon, ...rest }: StubProps) => (
  <div {...domProps(rest)}>
    {icon}
    <span>{label ?? children}</span>
  </div>
);

const Tooltip = ({ children }: StubProps) => <>{children}</>;
const Divider = () => <hr />;
const Alert = ({ children, ...rest }: StubProps) => (
  <div role="alert" {...domProps(rest)}>
    {children}
  </div>
);
const CircularProgress = () => <span role="progressbar" aria-label="loading" />;
const Dialog = ({ children, open, ...rest }: StubProps) =>
  open ? (
    <div role="dialog" {...domProps(rest)}>
      {children}
    </div>
  ) : null;
const DialogTitle = ({ children, ...rest }: StubProps) => <div {...domProps(rest)}>{children}</div>;
const DialogContent = ({ children, ...rest }: StubProps) => <div {...domProps(rest)}>{children}</div>;
const Link = ({ children, href, ...rest }: StubProps) => (
  <a href={href} {...domProps(rest)}>
    {children}
  </a>
);

export const createProgrammeMaterial = () => ({
  MaterialCore: {
    Box,
    Typography,
    Button,
    IconButton,
    Chip,
    Tooltip,
    Divider,
    Alert,
    CircularProgress,
    Dialog,
    DialogTitle,
    DialogContent,
    Link,
  },
  MaterialIcons: {},
});

/** A package as the reconciler reports it. */
export const makePackage = (overrides: Partial<ProgrammePackage> & { id: string }): ProgrammePackage => ({
  title: `Package ${overrides.id}`,
  dependsOn: [],
  state: 'pending',
  attempt: 0,
  dispatchId: null,
  childInstanceId: null,
  dispatchedAt: null,
  lastProgressAt: '2027-01-01T10:00:00.000Z',
  completedAt: null,
  prUrl: null,
  mergedSha: null,
  status: null,
  outcomeSource: 'reconciler',
  lastError: null,
  ...overrides,
});

/** A programme as `programmes()` / `programme()` report it. */
export const makeProgramme = (overrides: Partial<Programme> = {}): Programme => ({
  programmeId: 'programme-one',
  name: 'Programme One',
  description: 'A programme used by the tests',
  state: 'active',
  ownerEmail: 'owner@example.com',
  childWorkflowId: 'core.ProcessAITicket@1.4.10',
  slaMinutes: 240,
  maxAttempts: 2,
  counts: [
    { state: 'running', count: 1 },
    { state: 'succeeded', count: 1 },
    { state: 'pending', count: 1 },
  ],
  packages: [
    makePackage({ id: 'wp-01', state: 'succeeded', attempt: 1, childInstanceId: '6b363581792819b8fac06aa7' }),
    makePackage({ id: 'wp-02', state: 'running', attempt: 1, dependsOn: ['wp-01'], childInstanceId: '6b363581792819b8fac06aa8', status: 'awaiting_merge' }),
    makePackage({ id: 'wp-03', state: 'pending', dependsOn: ['wp-02'] }),
  ],
  createdAt: '2026-12-31T10:59:08.567Z',
  updatedAt: '2027-01-01T10:30:00.000Z',
  completedAt: null,
  pausedAt: null,
  abortedAt: null,
  notificationChannel: null,
  notifiedEvent: null,
  ...overrides,
});

const IS_DETAIL = /programme\s*\(\s*programmeId/;
const IS_LIST = /programmes\s*\(/;

export interface ProgrammeHarness {
  reactory: any;
  il8n: { t: (key: string, options?: Record<string, unknown>) => string };
  graphqlQuery: jest.Mock;
  /** Variables of every `programmes(...)` read, in order. */
  listQueries: () => Array<Record<string, any>>;
  /** Variables of every `programme(programmeId)` read, in order. */
  detailQueries: () => Array<Record<string, any>>;
  /** What the list read answers with. */
  setProgrammes: (programmes: Programme[] | null) => void;
  /** What the detail read answers with (`null` = the contract's "not here"). */
  setProgramme: (programme: Programme | null) => void;
  /** Make the next detail read raise a refusal with this message. */
  refuseNextDetail: (message?: string) => void;
  /** Make the next detail read raise a transport error. */
  breakNextDetail: () => void;
  /** Make the next list read raise. */
  breakNextList: () => void;
  /** Props the read-only designer pane was mounted with, in order. */
  inspectorCalls: () => Array<Record<string, any>>;
  /** Props `core.WorkflowInstanceInspector@1.0.0` was resolved with. */
  inspectorFqns: () => string[];
}

export const createProgrammeHarness = (
  options: { programmes?: Programme[]; programme?: Programme | null } = {},
): ProgrammeHarness => {
  const Material = createProgrammeMaterial();

  let list: Programme[] | null =
    options.programmes === undefined ? [makeProgramme({ programmeId: 'programme-one' })] : options.programmes;
  let detail: Programme | null = options.programme === undefined ? makeProgramme() : options.programme;

  let detailRefusal: string | null = null;
  let detailTransportFailure: Error | null = null;
  let listTransportFailure: Error | null = null;

  const listCalls: Array<Record<string, any>> = [];
  const detailCalls: Array<Record<string, any>> = [];
  const inspectorCalls: Array<Record<string, any>> = [];
  const inspectorFqns: string[] = [];

  const graphqlQuery = jest.fn(async (document: string, variables: Record<string, any> = {}) => {
    const text = String(document);

    if (IS_DETAIL.test(text)) {
      detailCalls.push(variables ?? {});
      if (detailTransportFailure) {
        const failure = detailTransportFailure;
        detailTransportFailure = null;
        throw failure;
      }
      if (detailRefusal) {
        const message = detailRefusal;
        detailRefusal = null;
        // What Apollo hands the caller when a resolver raises.
        const error: any = new Error(message);
        error.graphQLErrors = [{ message }];
        throw error;
      }
      return { data: { programme: detail } };
    }

    if (IS_LIST.test(text)) {
      listCalls.push(variables ?? {});
      if (listTransportFailure) {
        const failure = listTransportFailure;
        listTransportFailure = null;
        throw failure;
      }
      return { data: { programmes: list ?? [] } };
    }

    throw new Error(`Unexpected document: ${text.slice(0, 60)}`);
  });

  // The read-only designer pane, resolved by FQN - a stub that records its props.
  const InspectorStub: React.FC<any> = (props) => {
    inspectorCalls.push(props);
    return <div data-testid="workflow-instance-inspector" data-instance-id={props.instanceId} />;
  };

  const reactory = {
    graphqlQuery,
    getComponents: jest.fn((fqns: string[] = []) => {
      const result: Record<string, any> = {};
      fqns.forEach((fqn) => inspectorFqns.push(fqn));
      if (fqns.includes('material-ui.Material')) result.Material = Material;
      if (fqns.includes('core.WorkflowInstanceInspector@1.0.0')) {
        result.WorkflowInstanceInspector = InspectorStub;
      }
      return result;
    }),
  };

  return {
    reactory,
    il8n: { t: (_key: string, options?: Record<string, unknown>) => String(options?.defaultValue ?? '') },
    graphqlQuery,
    listQueries: () => listCalls,
    detailQueries: () => detailCalls,
    setProgrammes: (next) => {
      list = next;
    },
    setProgramme: (next) => {
      detail = next;
    },
    refuseNextDetail: (message = 'This programme belongs to another user.') => {
      detailRefusal = message;
    },
    breakNextDetail: () => {
      detailTransportFailure = new Error('Network error: Failed to fetch');
    },
    breakNextList: () => {
      listTransportFailure = new Error('Network error: Failed to fetch');
    },
    inspectorCalls: () => inspectorCalls,
    inspectorFqns: () => inspectorFqns,
  };
};
