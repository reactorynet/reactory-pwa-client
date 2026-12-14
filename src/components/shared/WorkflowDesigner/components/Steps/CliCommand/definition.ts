import { StepDefinition, PortType } from '../../../types';

export const CliCommandStepDefinition: StepDefinition = {
  id: 'cli_command',
  name: 'CLI Command',
  category: 'action',
  description: 'Execute a command-line command',
  icon: 'code',
  color: '#455a64',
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
      name: 'stdout',
      type: PortType.OUTPUT,
      dataType: 'string',
      description: 'Standard output from the command'
    },
    {
      name: 'exitCode',
      type: PortType.OUTPUT,
      dataType: 'number',
      description: 'Process exit code'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'CLI Command'
      },
      command: {
        type: 'string',
        title: 'Command'
      },
      args: {
        type: 'array',
        title: 'Arguments',
        items: { type: 'string' }
      },
      cwd: {
        type: 'string',
        title: 'Working Directory'
      },
      env: {
        type: 'object',
        title: 'Environment Variables',
        additionalProperties: { type: 'string' }
      },
      timeout: {
        type: 'number',
        title: 'Timeout (ms)',
        minimum: 0
      },
      shell: {
        type: 'boolean',
        title: 'Run in Shell',
        default: true
      },
      failOnError: {
        type: 'boolean',
        title: 'Fail on Error',
        default: true
      },
      expectedExitCodes: {
        type: 'array',
        title: 'Expected Exit Codes',
        items: { type: 'integer' }
      },
      stdin: {
        type: 'string',
        title: 'Standard Input'
      },
      output: {
        type: 'object',
        title: 'Output Handling',
        properties: {
          captureStdout: {
            type: 'boolean',
            title: 'Capture stdout',
            default: true
          },
          captureStderr: {
            type: 'boolean',
            title: 'Capture stderr',
            default: true
          },
          streamOutput: {
            type: 'boolean',
            title: 'Stream output',
            default: false
          },
          maxOutputSize: {
            type: 'number',
            title: 'Max output size (bytes)',
            minimum: 1
          }
        }
      },
      streamChannelId: {
        type: 'string',
        title: 'Stream Channel ID'
      }
    },
    required: ['name', 'command']
  },
  defaultProperties: {
    name: 'CLI Command',
    command: ''
  },
  uiSchema: {
    'ui:order': [
      'name', 'command', 'args', 'cwd', 'env', 'timeout', 'shell', 'failOnError',
      'expectedExitCodes', 'stdin', 'output', 'streamChannelId', '*'
    ],
    command: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'console', rows: 3 },
      'ui:help': 'The command to run. ${...} expressions are resolved.'
    },
    args: {
      // Arguments are often whole scripts (node -e, python -c), so each one
      // grows with its content up to 100 rows and scrolls beyond that.
      items: {
        'ui:widget': 'textarea',
        'ui:options': { rows: 1, maxRows: 100, inputProps: { style: { fontFamily: 'monospace' } } }
      },
      'ui:help': 'Appended to the command, each shell-escaped. ${...} expressions are resolved.'
    },
    cwd: {
      'ui:placeholder': '/path/to/workdir',
      'ui:help': 'Defaults to the server process directory. ${...} works.'
    },
    env: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Variable',
        valueTitle: 'Value',
        valuePlaceholder: '${input.token}',
        addLabel: 'Add variable',
        emptyText: 'No extra environment variables.'
      },
      'ui:help': 'Added to the server environment. Values may use ${...}.'
    },
    timeout: {
      'ui:help': 'Milliseconds. Leave empty for the server default of 120000; 0 disables the timeout.'
    },
    shell: {
      'ui:help': 'Run the command through a shell. On by default.'
    },
    failOnError: {
      'ui:help': 'Fail the step when the exit code is not in the expected list. On by default.'
    },
    expectedExitCodes: {
      'ui:help': 'Exit codes treated as success. Defaults to 0.'
    },
    stdin: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 3, maxRows: 100, inputProps: { style: { fontFamily: 'monospace' } } },
      'ui:help': 'Written to the command standard input. ${...} expressions are resolved.'
    },
    output: {
      'ui:order': ['captureStdout', 'captureStderr', 'streamOutput', 'maxOutputSize', '*'],
      maxOutputSize: {
        'ui:help': 'Bytes. Defaults to 1048576 (1 MB).'
      }
    },
    streamChannelId: {
      'ui:help': 'Channel that live output is published to when streaming. Defaults to the workflow instance.'
    }
  },
  tags: ['action', 'cli', 'command', 'shell', 'execute'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'CMD',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x455a64,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 6
        },
        dimensions: {
          width: 100,
          height: 70
        }
      }
    }
  }
};
