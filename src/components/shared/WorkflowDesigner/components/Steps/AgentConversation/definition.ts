import { StepDefinition, PortType } from '../../../types';

export const AgentConversationStepDefinition: StepDefinition = {
  id: 'agent_conversation',
  name: 'AI Agent Conversation',
  category: 'integration',
  description: 'Run one turn of a conversation with an AI agent (persona), with its tools',
  icon: 'smart_toy',
  color: '#7b1fa2',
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
      name: 'response',
      type: PortType.OUTPUT,
      dataType: 'object',
      description: 'Agent response { sessionId, content, structuredContent }'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'AI Agent Conversation'
      },
      personaId: {
        type: 'string',
        title: 'Agent'
      },
      message: {
        type: 'string',
        title: 'Message'
      },
      promptKey: {
        type: 'string',
        title: 'Prompt Key'
      },
      promptVariables: {
        type: 'object',
        title: 'Prompt Variables',
        additionalProperties: {}
      },
      instructions: {
        type: 'string',
        title: 'Instructions'
      },
      promptMergeStrategy: {
        type: 'string',
        title: 'Merge Instructions',
        enum: ['append', 'prepend', 'replace'],
        default: 'append'
      },
      toolApprovalMode: {
        type: 'string',
        title: 'Tool Approval',
        enum: ['auto', 'safe_auto', 'prompt', 'plan'],
        default: 'auto'
      },
      maxToolIterations: {
        type: 'integer',
        title: 'Max Tool Iterations',
        minimum: 1
      },
      provider: {
        type: 'string',
        title: 'Provider'
      },
      model: {
        type: 'string',
        title: 'Model'
      },
      providerConfig: {
        type: 'object',
        title: 'Provider Config'
      },
      sessionId: {
        type: 'string',
        title: 'Resume Session'
      },
      maxAttempts: {
        type: 'integer',
        title: 'Max Attempts',
        minimum: 1,
        maximum: 10
      },
      attemptDelayMs: {
        type: 'number',
        title: 'Attempt Delay (ms)',
        minimum: 0
      },
      role: {
        type: 'string',
        title: 'Role',
        enum: ['user', 'tool', 'assistant', 'system']
      },
      toolCallId: {
        type: 'string',
        title: 'Tool Call ID'
      },
      toolName: {
        type: 'string',
        title: 'Tool Name'
      },
      toolArgs: {
        title: 'Tool Arguments'
      }
    },
    required: ['name', 'personaId']
  },
  defaultProperties: {
    name: 'AI Agent Conversation',
    toolApprovalMode: 'auto'
  },
  uiSchema: {
    'ui:order': [
      'name', 'personaId', 'message', 'promptKey', 'promptVariables', 'instructions', 'promptMergeStrategy',
      'toolApprovalMode', 'maxToolIterations', 'provider', 'model', 'providerConfig', 'sessionId',
      'maxAttempts', 'attemptDelayMs', 'role', 'toolCallId', 'toolName', 'toolArgs', '*'
    ],
    personaId: {
      'ui:placeholder': 'reactor',
      'ui:help': 'The agent (persona) id to talk to. Supports ${...} templates.'
    },
    message: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 8 },
      'ui:help': 'What is sent to the agent. Required unless Prompt Key is set. ${...} expressions are resolved.'
    },
    promptKey: {
      'ui:placeholder': 'commitReviewPrompt',
      'ui:help': 'Send a named prompt from the agent\'s prompt library instead of Message. Cannot be used with Tool Call ID.'
    },
    promptVariables: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Variable',
        valueTitle: 'Value',
        valuePlaceholder: '${steps.getBranch.outputs.stdout}',
        addLabel: 'Add variable',
        emptyText: 'No prompt variables.'
      },
      'ui:help': 'Values for the ${...} placeholders of the named prompt. Text values are resolved first.'
    },
    instructions: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 6 },
      'ui:help': 'System prompt for a new conversation. Not used when the step resumes a session.'
    },
    promptMergeStrategy: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'append', value: 'append', label: 'Append to the agent\'s prompt' },
          { key: 'prepend', value: 'prepend', label: 'Prepend to the agent\'s prompt' },
          { key: 'replace', value: 'replace', label: 'Replace the agent\'s prompt' }
        ]
      },
      'ui:help': 'How Instructions combine with the agent\'s own system prompt in a new conversation.'
    },
    toolApprovalMode: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'auto', value: 'auto', label: 'Auto (run every tool)' },
          { key: 'safe_auto', value: 'safe_auto', label: 'Safe auto (ask before risky tools)' },
          { key: 'prompt', value: 'prompt', label: 'Prompt (ask before every tool)' },
          { key: 'plan', value: 'plan', label: 'Plan (read-only tools only)' }
        ]
      },
      'ui:help': 'Which tools the agent may run without asking. Also applied when the step resumes a session.'
    },
    maxToolIterations: {
      'ui:help': 'Most tool calls in one turn. Blank uses the platform default. A turn that reaches it fails as truncated.'
    },
    provider: {
      'ui:help': 'Overrides the agent\'s provider for this conversation. Supports ${...} templates.'
    },
    model: {
      'ui:help': 'Overrides the agent\'s model for this conversation. Supports ${...} templates.'
    },
    providerConfig: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Settings for this turn, such as structuredOutput (a JSON schema the reply must match) or reasoningEffort.'
    },
    sessionId: {
      'ui:placeholder': '${variables.sessionId}',
      'ui:help': 'Continue an existing conversation. Blank, or a ${...} that does not resolve, starts a new one.'
    },
    maxAttempts: {
      'ui:help': 'Tries for a turn that reports a failure, from 1 to 10. Blank tries once. A truncated turn is not retried.'
    },
    attemptDelayMs: {
      'ui:help': 'Milliseconds to wait between attempts.'
    },
    role: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'user', value: 'user', label: 'User' },
          { key: 'tool', value: 'tool', label: 'Tool' },
          { key: 'assistant', value: 'assistant', label: 'Assistant' },
          { key: 'system', value: 'system', label: 'System' }
        ]
      },
      'ui:help': 'Who the message is from. Blank sends it as the user, or as a tool result when Tool Call ID is set.'
    },
    toolCallId: {
      'ui:help': 'Answer a tool call the agent made in this session: Message is sent back as that call\'s result. Needs Resume Session.'
    },
    toolName: {
      'ui:help': 'The tool being answered. Used with Tool Call ID.'
    },
    toolArgs: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 },
      'ui:help': 'The arguments the tool was called with, kept with the result. Used with Tool Call ID.'
    }
  },
  tags: ['ai', 'agent', 'conversation', 'reactor', 'integration'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'AI',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x7b1fa2,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 6
        },
        dimensions: {
          width: 130,
          height: 90
        }
      }
    }
  }
};
