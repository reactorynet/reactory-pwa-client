import { StepDefinition, PortType } from '../../../types';

export const RESTStepDefinition: StepDefinition = {
  id: 'api_call',
  name: 'REST API',
  category: 'integration',
  description: 'Execute REST API request',
  icon: 'http',
  color: '#00bcd4',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'body',
      type: PortType.INPUT,
      dataType: 'any',
      description: 'Request body data'
    },
    {
      name: 'params',
      type: PortType.INPUT,
      dataType: 'object',
      description: 'URL parameters'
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
      name: 'response',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Response data from API'
    },
    {
      name: 'error',
      type: PortType.OUTPUT,
      dataType: 'error',
      description: 'Error if request fails'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'REST API Call'
      },
      method: {
        type: 'string',
        title: 'HTTP Method',
        enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'],
        default: 'GET'
      },
      url: {
        type: 'string',
        title: 'URL'
      },
      headers: {
        type: 'object',
        title: 'Headers',
        additionalProperties: { type: 'string' }
      },
      params: {
        type: 'object',
        title: 'Query Parameters',
        additionalProperties: { type: 'string' }
      },
      body: {
        title: 'Body',
        description: 'Sent with POST, PUT and PATCH. An object is sent as JSON.'
      },
      auth: {
        type: 'object',
        title: 'Authentication',
        properties: {
          type: {
            type: 'string',
            title: 'Type',
            enum: ['bearer', 'basic', 'api-key']
          },
          token: { type: 'string', title: 'Bearer Token' },
          username: { type: 'string', title: 'Username' },
          password: { type: 'string', title: 'Password' },
          apiKey: { type: 'string', title: 'API Key' },
          headerName: { type: 'string', title: 'API Key Header' }
        }
      },
      timeout: {
        type: 'number',
        title: 'Timeout (ms)',
        minimum: 0
      },
      expectedStatusCodes: {
        type: 'array',
        title: 'Expected Status Codes',
        items: { type: 'integer', minimum: 100, maximum: 599 }
      },
      retry: {
        type: 'object',
        title: 'Retry',
        properties: {
          maxRetries: { type: 'integer', title: 'Max Retries', minimum: 0 },
          delay: { type: 'number', title: 'Delay (ms)', minimum: 0 },
          retryOnStatus: {
            type: 'array',
            title: 'Retry On Status',
            items: { type: 'integer' }
          }
        }
      },
      response: {
        type: 'object',
        title: 'Response',
        properties: {
          bodyType: {
            type: 'string',
            title: 'Body Type',
            enum: ['json', 'text', 'buffer']
          },
          expectedStatus: {
            type: 'array',
            title: 'Expected Status (override)',
            items: { type: 'integer', minimum: 100, maximum: 599 }
          },
          extract: {
            type: 'array',
            title: 'Extract',
            items: { type: 'string' }
          }
        }
      }
    },
    required: ['name', 'url']
  },
  defaultProperties: {
    name: 'REST API Call',
    method: 'GET'
  },
  uiSchema: {
    'ui:order': ['name', 'method', 'url', 'headers', 'params', 'body', 'auth', 'timeout', 'expectedStatusCodes', 'retry', 'response', '*'],
    method: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'GET', value: 'GET', label: 'GET', icon: 'download' },
          { key: 'POST', value: 'POST', label: 'POST', icon: 'upload' },
          { key: 'PUT', value: 'PUT', label: 'PUT', icon: 'edit' },
          { key: 'PATCH', value: 'PATCH', label: 'PATCH', icon: 'build' },
          { key: 'DELETE', value: 'DELETE', label: 'DELETE', icon: 'delete' },
          { key: 'HEAD', value: 'HEAD', label: 'HEAD', icon: 'info' },
          { key: 'OPTIONS', value: 'OPTIONS', label: 'OPTIONS', icon: 'tune' }
        ]
      }
    },
    url: {
      'ui:placeholder': '${env.API_BASE_URL}/resources',
      'ui:help': 'Supports ${variable} substitution.'
    },
    headers: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Header',
        keyPlaceholder: 'Content-Type',
        valuePlaceholder: 'application/json',
        addLabel: 'Add header',
        emptyText: 'No headers.'
      }
    },
    params: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Parameter',
        addLabel: 'Add parameter',
        emptyText: 'No query parameters.'
      }
    },
    body: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 6 }
    },
    auth: {
      type: {
        'ui:widget': 'SelectWidget',
        'ui:options': {
          selectOptions: [
            { key: 'bearer', value: 'bearer', label: 'Bearer Token', icon: 'token' },
            { key: 'basic', value: 'basic', label: 'Basic Auth', icon: 'person' },
            { key: 'api-key', value: 'api-key', label: 'API Key', icon: 'key' }
          ]
        },
        'ui:help': 'Leave empty to send no credentials.'
      },
      password: { 'ui:widget': 'password' },
      headerName: { 'ui:placeholder': 'X-API-Key' }
    },
    timeout: {
      'ui:help': 'Milliseconds before the request is abandoned.'
    },
    expectedStatusCodes: {
      'ui:help': 'Status codes that count as success, such as 200 and 404 for a lookup. Any other status fails the step. Empty accepts any 2xx.'
    },
    retry: {
      delay: { 'ui:help': 'Milliseconds between attempts.' }
    },
    response: {
      bodyType: {
        'ui:widget': 'SelectWidget',
        'ui:options': {
          selectOptions: [
            { key: 'json', value: 'json', label: 'JSON' },
            { key: 'text', value: 'text', label: 'Text' },
            { key: 'buffer', value: 'buffer', label: 'Buffer' }
          ]
        }
      },
      expectedStatus: { 'ui:help': 'Used instead of Expected Status Codes when set. Usually left empty.' },
      extract: { 'ui:help': 'Paths into the response body to return as outputs.' }
    }
  },
  tags: ['integration', 'rest', 'api', 'http'],
  // Rendering configuration
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'HTTP',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x00bcd4, // Cyan
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 10  // 3 inputs + 3 outputs + 4 extras
        },
        dimensions: {
          width: 130,
          height: 90
        }
      },
      animation: {
        executing: {
          pulse: true,
          color: 0x00bcd4,
          duration: 600
        }
      }
    }
  }
};
