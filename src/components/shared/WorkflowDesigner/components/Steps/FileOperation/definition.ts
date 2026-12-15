import { StepDefinition, PortType } from '../../../types';
import { fieldsByValue } from '../conditionalFields';

const DESTINATION = { type: 'string', title: 'Destination' };
const CONTENT = { type: 'string', title: 'Content' };
const ENCODING = { type: 'string', title: 'Encoding', default: 'utf8' };

const OPTION_FIELDS: Record<string, Record<string, unknown>> = {
  createParents: { type: 'boolean', title: 'Create parent directories' },
  overwrite: { type: 'boolean', title: 'Overwrite existing' },
  recursive: { type: 'boolean', title: 'Recursive' },
  maxSize: { type: 'number', title: 'Max read size (bytes)', minimum: 1 },
  mode: { type: 'number', title: 'File mode', minimum: 0 },
  pattern: { type: 'string', title: 'Name pattern' }
};

// Each operation's options object holds only the options that operation reads.
const options = (...keys: string[]): Record<string, unknown> => ({
  type: 'object',
  title: 'Options',
  properties: Object.fromEntries(keys.map((key) => [key, OPTION_FIELDS[key]]))
});

export const FileOperationStepDefinition: StepDefinition = {
  id: 'file_operation',
  name: 'File Operation',
  category: 'action',
  description: 'Perform file system operations (read, write, copy, move, delete)',
  icon: 'folder',
  color: '#8d6e63',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'source',
      type: PortType.INPUT,
      dataType: 'string',
      description: 'Source file path'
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
      name: 'result',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Operation result (file content, status, etc.)'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'File Operation'
      },
      operation: {
        type: 'string',
        title: 'Operation',
        enum: ['read', 'write', 'copy', 'move', 'delete', 'mkdir', 'rmdir', 'exists', 'stat', 'list']
      },
      path: {
        type: 'string',
        title: 'Path'
      }
    },
    required: ['name', 'operation', 'path'],
    dependencies: fieldsByValue('operation', [
      { values: ['read'], properties: { encoding: ENCODING, options: options('maxSize') } },
      { values: ['write'], properties: { content: CONTENT, encoding: ENCODING, options: options('createParents', 'overwrite', 'mode') } },
      { values: ['copy'], properties: { destination: DESTINATION, options: options('createParents', 'overwrite', 'recursive') } },
      { values: ['move'], properties: { destination: DESTINATION, options: options('createParents') } },
      { values: ['delete', 'rmdir'], properties: { options: options('recursive') } },
      { values: ['mkdir'], properties: { options: options('recursive', 'mode') } },
      { values: ['list'], properties: { options: options('pattern') } },
      { values: ['exists', 'stat'] }
    ])
  },
  configFolds: {
    options: ['overwrite', 'createParents', 'recursive']
  },
  defaultProperties: {
    name: 'File Operation',
    operation: 'read',
    path: ''
  },
  uiSchema: {
    'ui:order': ['name', 'operation', 'path', '*'],
    operation: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'read', value: 'read', label: 'Read file', icon: 'description' },
          { key: 'write', value: 'write', label: 'Write file', icon: 'edit' },
          { key: 'copy', value: 'copy', label: 'Copy', icon: 'content_copy' },
          { key: 'move', value: 'move', label: 'Move', icon: 'drive_file_move' },
          { key: 'delete', value: 'delete', label: 'Delete', icon: 'delete' },
          { key: 'mkdir', value: 'mkdir', label: 'Create directory', icon: 'create_new_folder' },
          { key: 'rmdir', value: 'rmdir', label: 'Remove directory', icon: 'folder_delete' },
          { key: 'exists', value: 'exists', label: 'Exists', icon: 'help_outline' },
          { key: 'stat', value: 'stat', label: 'Stat', icon: 'info' },
          { key: 'list', value: 'list', label: 'List directory', icon: 'list' }
        ]
      }
    },
    path: {
      'ui:placeholder': '/path/to/file',
      'ui:help': 'The file or directory to act on. ${...} expressions are resolved.'
    },
    destination: {
      'ui:help': 'Target path. ${...} works.'
    },
    content: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'text', rows: 6 },
      'ui:help': '${...} expressions are resolved.'
    },
    encoding: {
      'ui:help': 'Defaults to utf8.'
    },
    options: {
      createParents: {
        'ui:help': 'Create missing parent directories.'
      },
      overwrite: {
        'ui:help': 'Replace an existing target. Without it an existing target is an error.'
      },
      recursive: {
        'ui:help': 'Include directory contents, or create nested directories.'
      },
      maxSize: {
        'ui:help': 'Bytes; defaults to 10485760 (10 MB).'
      },
      mode: {
        'ui:help': 'Numeric permission bits, e.g. 420 for 0644.'
      },
      pattern: {
        'ui:help': 'Filter names with * as a wildcard.'
      }
    }
  },
  tags: ['action', 'file', 'io', 'filesystem'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'IO',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x8d6e63,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          pinCount: 4
        },
        dimensions: {
          width: 100,
          height: 60
        }
      }
    }
  }
};
