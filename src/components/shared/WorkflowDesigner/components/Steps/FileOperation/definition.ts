import { StepDefinition, PortType } from '../../../types';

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
      },
      destination: {
        type: 'string',
        title: 'Destination'
      },
      content: {
        type: 'string',
        title: 'Content'
      },
      encoding: {
        type: 'string',
        title: 'Encoding',
        default: 'utf8'
      },
      options: {
        type: 'object',
        title: 'Options',
        properties: {
          createParents: {
            type: 'boolean',
            title: 'Create parent directories'
          },
          overwrite: {
            type: 'boolean',
            title: 'Overwrite existing'
          },
          recursive: {
            type: 'boolean',
            title: 'Recursive'
          },
          maxSize: {
            type: 'number',
            title: 'Max read size (bytes)',
            minimum: 1
          },
          mode: {
            type: 'number',
            title: 'File mode',
            minimum: 0
          },
          pattern: {
            type: 'string',
            title: 'Name pattern'
          }
        }
      }
    },
    required: ['name', 'operation', 'path']
  },
  defaultProperties: {
    name: 'File Operation',
    operation: 'read',
    path: ''
  },
  uiSchema: {
    'ui:order': ['name', 'operation', 'path', 'destination', 'content', 'encoding', 'options', '*'],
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
      'ui:help': 'Target path. Used by copy and move only. ${...} works.'
    },
    content: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'text', rows: 6 },
      'ui:help': 'Used by write only. ${...} expressions are resolved.'
    },
    encoding: {
      'ui:help': 'Used by read and write.'
    },
    options: {
      'ui:order': ['createParents', 'overwrite', 'recursive', 'maxSize', 'mode', 'pattern', '*'],
      createParents: {
        'ui:help': 'Write, copy and move: create missing parent directories.'
      },
      overwrite: {
        'ui:help': 'Write and copy: replace an existing target. Without it an existing target is an error.'
      },
      recursive: {
        'ui:help': 'Copy, delete, mkdir and rmdir: include directory contents or create nested directories.'
      },
      maxSize: {
        'ui:help': 'Read only. Bytes; defaults to 10485760 (10 MB).'
      },
      mode: {
        'ui:help': 'Write and mkdir. Numeric permission bits, e.g. 420 for 0644.'
      },
      pattern: {
        'ui:help': 'List only. Filter names with * as a wildcard.'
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
