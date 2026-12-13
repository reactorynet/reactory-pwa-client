import { StepDefinition, PortType } from '../../../types';

export const PythonScriptStepDefinition: StepDefinition = {
  id: 'python_script',
  name: 'Python Script',
  category: 'action',
  description: 'Run an inline Python script or a Python file and read back the JSON it writes',
  icon: 'code',
  color: '#3776ab',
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
      name: 'outputs',
      type: PortType.OUTPUT,
      dataType: 'object',
      description: 'The JSON object the script writes to REACTORY_OUTPUT_FILE'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Python Script'
      },
      script: {
        type: 'string',
        title: 'Script'
      },
      scriptPath: {
        type: 'string',
        title: 'Script File'
      },
      pythonPath: {
        type: 'string',
        title: 'Python Executable'
      },
      env: {
        type: 'object',
        title: 'Environment Variables',
        additionalProperties: { type: 'string' }
      },
      timeout: {
        type: 'number',
        title: 'Timeout (ms)',
        minimum: 1
      },
      failOnError: {
        type: 'boolean',
        title: 'Fail on Error',
        default: true
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Python Script'
  },
  uiSchema: {
    'ui:order': ['name', 'script', 'scriptPath', 'pythonPath', 'env', 'timeout', 'failOnError', '*'],
    script: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'python', rows: 12 },
      'ui:help': 'Set this or Script File. The step inputs are in the JSON file named by REACTORY_INPUT_FILE; write a JSON object to REACTORY_OUTPUT_FILE to return outputs. ${...} expressions are resolved first.'
    },
    scriptPath: {
      'ui:placeholder': '/path/to/transform.py',
      'ui:help': 'A Python file on the server, used when Script is empty. Supports ${...} templates.'
    },
    pythonPath: {
      'ui:placeholder': 'python3',
      'ui:help': 'Blank uses python3.'
    },
    env: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Variable',
        valueTitle: 'Value',
        addLabel: 'Add variable',
        emptyText: 'No extra environment variables.'
      },
      'ui:help': 'Added to the server environment for the script.'
    },
    timeout: {
      'ui:help': 'Milliseconds before the script is stopped. Blank uses 60000.'
    },
    failOnError: {
      'ui:help': 'Fail the step when the script exits with a non-zero code. On by default.'
    }
  },
  tags: ['action', 'python', 'script', 'etl'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'PY',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x3776ab,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          pinCount: 4
        },
        dimensions: {
          width: 110,
          height: 70
        }
      }
    }
  }
};
