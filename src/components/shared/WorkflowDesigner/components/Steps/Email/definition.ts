import { StepDefinition, PortType } from '../../../types';

export const EmailStepDefinition: StepDefinition = {
  id: 'email',
  name: 'Send Email',
  category: 'integration',
  description: 'Send an email via the Reactory email service',
  icon: 'email',
  color: '#ec407a',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'sent', type: PortType.OUTPUT, dataType: 'object', description: 'Send result { sent, messageId }' },
    { name: 'error', type: PortType.OUTPUT, dataType: 'error', description: 'Error if sending fails' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name'
      },
      to: {
        type: 'array',
        title: 'To',
        items: { type: 'string' }
      },
      subject: {
        type: 'string',
        title: 'Subject'
      },
      body: {
        type: 'string',
        title: 'Body (plain text)'
      },
      html: {
        type: 'string',
        title: 'Body (HTML)'
      },
      from: {
        type: 'string',
        title: 'From'
      },
      cc: {
        type: 'array',
        title: 'Cc',
        items: { type: 'string' }
      },
      bcc: {
        type: 'array',
        title: 'Bcc',
        items: { type: 'string' }
      },
      templateId: {
        type: 'string',
        title: 'Template'
      },
      templateData: {
        type: 'object',
        title: 'Template Data'
      },
      attachments: {
        type: 'array',
        title: 'Attachments',
        items: {
          type: 'object',
          properties: {
            filename: { type: 'string', title: 'File name' },
            path: { type: 'string', title: 'Path or URL' },
            content: { type: 'string', title: 'Content' },
            contentType: { type: 'string', title: 'Content type' }
          },
          required: ['filename']
        }
      }
    },
    required: ['name', 'to', 'subject']
  },
  defaultProperties: { name: 'Send Email' },
  uiSchema: {
    'ui:order': ['name', 'to', 'subject', 'body', 'html', 'templateId', 'templateData', 'from', 'cc', 'bcc', 'attachments', '*'],
    'ui:description': 'Provide at least one of Body, HTML or Template.',
    to: {
      'ui:help': 'One address per entry. ${...} expressions work.'
    },
    subject: {
      'ui:help': '${...} expressions work.'
    },
    body: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'text' },
      'ui:help': 'Sent as the plain-text body. At least one of Body, HTML or Template is required.'
    },
    html: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'html' },
      'ui:help': 'Sent as the HTML body. At least one of Body, HTML or Template is required.'
    },
    from: {
      'ui:help': 'Leave blank to use the default sender.'
    },
    templateId: {
      'ui:help': 'Email template identifier. At least one of Body, HTML or Template is required.'
    },
    templateData: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Data rendered into the template, as a JSON object.'
    },
    attachments: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        layout: 'list',
        addLabel: 'Add attachment',
        emptyText: 'No attachments.',
        columns: [
          { field: 'filename', title: 'File name', widget: 'text' },
          { field: 'path', title: 'Path or URL', widget: 'text', helperText: 'Give a path or content.' },
          { field: 'content', title: 'Content', widget: 'textarea', fullWidth: true },
          { field: 'contentType', title: 'Content type', widget: 'text', placeholder: 'application/pdf' }
        ]
      }
    }
  },
  tags: ['integration', 'email', 'notification'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'MAIL',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0xec407a, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 6 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
