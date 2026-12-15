import { StepDefinition, PortType } from '../../../types';

const OPERATION_OPTIONS = [
  { key: 'search', value: 'search', label: 'Search nodes by term' },
  { key: 'node', value: 'node', label: 'Get one node' },
  { key: 'nodes', value: 'nodes', label: 'Get several nodes' },
  { key: 'children', value: 'children', label: 'List a node\'s children' },
  { key: 'links', value: 'links', label: 'List a node\'s links' },
  { key: 'subgraph', value: 'subgraph', label: 'Neighbourhood of a node' },
  { key: 'path', value: 'path', label: 'Path between two nodes' }
];

export const GraphQueryStepDefinition: StepDefinition = {
  id: 'graph_query',
  name: 'System Graph Query',
  category: 'integration',
  description: 'Search and walk the system graph: nodes, children, links, subgraphs and paths',
  icon: 'hub',
  color: '#00695c',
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
      name: 'result',
      type: PortType.OUTPUT,
      dataType: 'object',
      description: 'Query result { operation, count, truncated, nodes, links }'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'System Graph Query'
      },
      operation: {
        type: 'string',
        title: 'Operation',
        enum: OPERATION_OPTIONS.map((option) => option.value),
        default: 'search'
      },
      term: {
        type: 'string',
        title: 'Search Term'
      },
      projectName: {
        type: 'string',
        title: 'Project'
      },
      nameSpace: {
        type: 'string',
        title: 'Project Namespace'
      },
      id: {
        title: 'Node ID'
      },
      key: {
        type: 'string',
        title: 'Ancestry Key'
      },
      ids: {
        type: 'array',
        title: 'Node IDs',
        items: {}
      },
      filter: {
        type: 'string',
        title: 'Name Filter'
      },
      rootId: {
        title: 'Root Node ID'
      },
      sourceId: {
        title: 'From Node ID'
      },
      targetId: {
        title: 'To Node ID'
      },
      depth: {
        type: 'integer',
        title: 'Depth',
        minimum: 1
      },
      direction: {
        type: 'string',
        title: 'Direction',
        enum: ['both', 'out', 'in'],
        default: 'both'
      },
      types: {
        type: 'array',
        title: 'Link Types',
        items: { type: 'string' }
      },
      nodeTypes: {
        type: 'array',
        title: 'Node Types',
        items: { type: 'string' }
      },
      limit: {
        type: 'integer',
        title: 'Limit',
        minimum: 1,
        maximum: 500
      }
    },
    required: ['name', 'operation']
  },
  defaultProperties: {
    name: 'System Graph Query',
    operation: 'search'
  },
  uiSchema: {
    'ui:order': [
      'name', 'operation', 'term', 'projectName', 'nameSpace', 'id', 'key', 'ids', 'filter',
      'rootId', 'sourceId', 'targetId', 'depth', 'direction', 'types', 'nodeTypes', 'limit', '*'
    ],
    operation: {
      'ui:widget': 'SelectWidget',
      'ui:options': { selectOptions: OPERATION_OPTIONS },
      'ui:help': 'Each operation reads only the fields that name it below.'
    },
    term: {
      'ui:placeholder': '${input.term}',
      'ui:help': 'Required for search. Supports ${...} templates.'
    },
    projectName: {
      'ui:help': 'Used by search, with Project Namespace, to search one project\'s index.'
    },
    nameSpace: {
      'ui:help': 'Used by search, with Project.'
    },
    id: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': 'Required for node, children and links. A number or a ${...} template.'
    },
    key: {
      'ui:help': 'Used by node and children: the ancestry key (rootId|...|nodeId) that locates a node below a folder.'
    },
    ids: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 3 },
      'ui:help': 'Required for nodes: a JSON array of node ids, each a number or a ${...} template.'
    },
    filter: {
      'ui:placeholder': '\\.tsx?$',
      'ui:help': 'Used by children: a regular expression on file names. Folders are always kept.'
    },
    rootId: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': 'Required for subgraph. A number or a ${...} template.'
    },
    sourceId: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': 'Required for path. A number or a ${...} template.'
    },
    targetId: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': 'Required for path. A number or a ${...} template.'
    },
    depth: {
      'ui:help': 'Subgraph: levels to walk, 1 to 3 (blank is 2). Path: longest path, 1 to 10 (blank is 6).'
    },
    direction: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'both', value: 'both', label: 'Both' },
          { key: 'out', value: 'out', label: 'Outgoing' },
          { key: 'in', value: 'in', label: 'Incoming' }
        ]
      },
      'ui:help': 'Used by links and subgraph.'
    },
    types: {
      'ui:help': 'Used by links, subgraph and path: follow only links of these types.'
    },
    nodeTypes: {
      'ui:help': 'Used by subgraph: keep only nodes of these types.'
    },
    limit: {
      'ui:help': 'Most nodes or links returned. Blank is 100; at most 500, and 200 for search.'
    }
  },
  tags: ['integration', 'graph', 'reactor', 'traversal', 'search'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'GQ',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x00695c,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 4
        },
        dimensions: {
          width: 130,
          height: 80
        }
      }
    }
  }
};
