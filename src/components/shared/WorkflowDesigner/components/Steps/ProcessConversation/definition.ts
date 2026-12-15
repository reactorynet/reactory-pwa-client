import { StepDefinition, PortType } from '../../../types';

export const ProcessConversationStepDefinition: StepDefinition = {
  id: 'process_conversation',
  name: 'Graph Conversation',
  category: 'integration',
  description: 'Extract the topics and references of a conversation into the system graph',
  icon: 'account_tree',
  color: '#6a1b9a',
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
      description: '{ conversationNodeId, nodesCreated, edgesCreated }'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Graph Conversation'
      },
      conversationId: {
        type: 'string',
        title: 'Conversation ID'
      },
      personaId: {
        type: 'string',
        title: 'Agent'
      }
    },
    required: ['name', 'conversationId']
  },
  defaultProperties: {
    name: 'Graph Conversation'
  },
  uiSchema: {
    'ui:order': ['name', 'conversationId', 'personaId', '*'],
    conversationId: {
      'ui:placeholder': '${input.conversationId}',
      'ui:help': 'The conversation to read. Supports ${...} templates. A conversation with no messages is skipped.'
    },
    personaId: {
      'ui:placeholder': 'reactor',
      'ui:help': 'The agent that extracts the graph. Blank uses reactor.'
    }
  },
  tags: ['integration', 'ai', 'conversation', 'graph', 'reactor'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'CNV',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x6a1b9a,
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
