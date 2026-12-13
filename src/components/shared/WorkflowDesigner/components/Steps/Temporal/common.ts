import { PortTemplate, PortType, StepRenderConfig } from '../../../types';

/**
 * Pieces every Temporal step form shares. The Temporal steps all read the same
 * connection and run keys, and two of them await a run the same way, so the
 * fields are written once here.
 */

export const TEMPORAL_COLOR = '#5c6bc0';

export const TEMPORAL_TAGS = ['integration', 'temporal', 'durable'];

export const temporalPorts = (outputName: string, outputDescription: string): {
  inputPorts: PortTemplate[];
  outputPorts: PortTemplate[];
} => ({
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    }
  ],
  outputPorts: [
    {
      name: 'next',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Next step in workflow'
    },
    {
      name: outputName,
      type: PortType.OUTPUT,
      dataType: 'object',
      description: outputDescription
    }
  ]
});

export const temporalRendering = (labelPrefix: string, pinCount = 4, height = 80): StepRenderConfig => ({
  webgl: {
    type: 'webgl',
    theme: 'circuit',
    circuit: {
      elementType: 'icChip',
      labelPrefix,
      colors: {
        body: 0x1a1a1a,
        bodyHover: 0x2a2a2a,
        bodySelected: 0x5c6bc0,
        pins: 0x808080,
        pinsConnected: 0xb87333
      },
      features: {
        hasNotch: true,
        pinCount
      },
      dimensions: {
        width: 130,
        height
      }
    }
  }
});

/** The run a step acts on. */
export const RUN_PROPERTIES: Record<string, unknown> = {
  workflowId: {
    type: 'string',
    title: 'Workflow ID'
  },
  runId: {
    type: 'string',
    title: 'Run ID'
  }
};

export const RUN_UI: Record<string, unknown> = {
  workflowId: {
    'ui:placeholder': 'order_${input.orderId}',
    'ui:help': 'The Temporal workflow id. Supports ${...} templates.'
  },
  runId: {
    'ui:help': 'Blank acts on the latest run. A ${...} that does not resolve counts as blank.'
  }
};

export const CONNECTION_PROPERTIES: Record<string, unknown> = {
  connectionKey: {
    type: 'string',
    title: 'Connection'
  },
  namespace: {
    type: 'string',
    title: 'Namespace'
  },
  connection: {
    type: 'object',
    title: 'Inline Connection'
  }
};

export const CONNECTION_ORDER = ['connectionKey', 'namespace', 'connection'];

export const CONNECTION_UI: Record<string, unknown> = {
  connectionKey: {
    'ui:help': 'A named Temporal connection from the tenant settings or the server environment. Blank uses the default connection.'
  },
  namespace: {
    'ui:help': 'Overrides the connection\'s namespace.'
  },
  connection: {
    'ui:widget': 'JsonEditorWidget',
    'ui:options': { rows: 4 },
    'ui:help': 'address, namespace, tls and apiKey, used instead of a named connection. Prefer a named connection to keeping an API key in the workflow.'
  }
};

/** How temporal_workflow and temporal_await wait for a run to finish. */
export const AWAIT_PROPERTIES: Record<string, unknown> = {
  awaitTimeout: {
    type: 'number',
    title: 'Await Timeout (ms)',
    minimum: 1
  },
  pollInterval: {
    type: 'number',
    title: 'Poll Interval (ms)',
    minimum: 1
  },
  eventName: {
    type: 'string',
    title: 'Settle Event'
  },
  eventKey: {
    type: 'string',
    title: 'Event Key'
  },
  resultPath: {
    type: 'string',
    title: 'Result Path'
  },
  maxResultBytes: {
    type: 'integer',
    title: 'Max Result Size (bytes)',
    minimum: 1
  },
  failOnWorkflowFailure: {
    type: 'boolean',
    title: 'Fail when the run fails',
    default: true
  }
};

export const AWAIT_ORDER = [
  'awaitTimeout', 'pollInterval', 'eventName', 'eventKey', 'resultPath', 'maxResultBytes', 'failOnWorkflowFailure'
];

export const awaitModeOption = (value: string): { key: string; value: string; label: string } => {
  const labels: Record<string, string> = {
    none: 'None (start and continue)',
    event: 'Event (suspend until the run settles)',
    sleep_poll: 'Sleep poll (suspend and check on an interval)',
    block_poll: 'Block poll (hold the step and check)'
  };
  return { key: value, value, label: labels[value] };
};

export const AWAIT_MODE_HELP =
  'Event needs the Temporal event bridge and falls back to sleep poll without it; both fall back to block poll on an engine that cannot suspend.';

export const AWAIT_UI: Record<string, unknown> = {
  awaitTimeout: {
    'ui:help': 'Give up waiting after this long; the step then fails with status AWAIT_TIMEOUT. Blank is 86400000 (24 hours).'
  },
  pollInterval: {
    'ui:help': 'Used by the poll modes. Blank is 10000.'
  },
  eventName: {
    'ui:placeholder': 'temporal.workflow.settled',
    'ui:help': 'The event the step waits for in event mode. Blank uses temporal.workflow.settled.'
  },
  eventKey: {
    'ui:help': 'Matches the event to this run. Blank uses the workflow id.'
  },
  resultPath: {
    'ui:placeholder': 'summary.total',
    'ui:help': 'A dot path into the run\'s result; only that part is kept, to keep large results out of the workflow.'
  },
  maxResultBytes: {
    'ui:help': 'A larger result is not kept; the outcome reports its size instead. Blank is 65536.'
  },
  failOnWorkflowFailure: {
    'ui:help': 'Off: a run that ends without completing is returned as the outcome instead of failing the step. An await timeout still fails it.'
  }
};

/** Positional arguments for a workflow, signal or query. */
export const argsProperty = (title: string): Record<string, unknown> => ({
  type: 'array',
  title,
  items: {}
});

export const argsUi = (help: string): Record<string, unknown> => ({
  'ui:widget': 'JsonEditorWidget',
  'ui:options': { rows: 4 },
  'ui:help': `${help} A JSON array; a string that is only \${...} keeps the type of what it refers to.`
});
