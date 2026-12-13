import { StepDefinition, PortType } from '../../../types';
import { fieldsByValue } from '../conditionalFields';

export const SearchStepDefinition: StepDefinition = {
  id: 'search',
  name: 'Search',
  category: 'integration',
  description: 'Search, index or manage a search index',
  icon: 'search',
  color: '#5c6bc0',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'results', type: PortType.OUTPUT, dataType: 'object', description: 'Search results' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: { type: 'string', title: 'Step Name', default: 'Search' },
      operation: {
        type: 'string',
        title: 'Operation',
        enum: ['search', 'index', 'createIndex', 'deleteIndex'],
        default: 'search',
      },
      indexName: { type: 'string', title: 'Index Name' },
    },
    required: ['name', 'operation', 'indexName'],
    dependencies: fieldsByValue('operation', [
      {
        values: ['search'],
        properties: {
          query: { type: 'string', title: 'Query' },
          fields: { type: 'array', title: 'Fields', items: { type: 'string' } },
          filters: {
            type: 'array',
            title: 'Filters',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string', title: 'Field' },
                op: {
                  type: 'string',
                  title: 'Operator',
                  enum: ['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'in', 'nin', 'exists', 'contains'],
                },
                value: { title: 'Value' },
              },
              required: ['field'],
            },
          },
          sort: {
            type: 'array',
            title: 'Sort',
            items: {
              type: 'object',
              properties: {
                field: { type: 'string', title: 'Field' },
                direction: { type: 'string', title: 'Direction', enum: ['asc', 'desc'] },
              },
              required: ['field'],
            },
          },
          limit: { type: 'integer', title: 'Limit', minimum: 0 },
          offset: { type: 'integer', title: 'Offset', minimum: 0 },
        },
      },
      {
        values: ['index'],
        properties: {
          documents: { type: 'array', title: 'Documents', items: { type: 'object' } },
        },
      },
      {
        values: ['createIndex'],
        properties: {
          searchableAttributes: { type: 'array', title: 'Searchable Attributes', items: { type: 'string' } },
          filterableAttributes: { type: 'array', title: 'Filterable Attributes', items: { type: 'string' } },
          sortableAttributes: { type: 'array', title: 'Sortable Attributes', items: { type: 'string' } },
        },
      },
      { values: ['deleteIndex'] },
    ]),
  },
  defaultProperties: { name: 'Search', operation: 'search' },
  uiSchema: {
    'ui:order': ['name', 'operation', 'indexName', '*'],
    operation: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'search', value: 'search', label: 'Search' },
          { key: 'index', value: 'index', label: 'Index' },
          { key: 'createIndex', value: 'createIndex', label: 'Create Index' },
          { key: 'deleteIndex', value: 'deleteIndex', label: 'Delete Index' },
        ],
      },
    },
    indexName: { 'ui:help': 'Supports ${...} templates.' },
    query: { 'ui:help': 'Free-text query. Required; an empty string matches everything. Supports ${...} templates.' },
    fields: { 'ui:help': 'Restrict the free-text match to these fields.' },
    filters: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        layout: 'table',
        addLabel: 'Add filter',
        emptyText: 'No filters.',
        columns: [
          { field: 'field', title: 'Field', widget: 'text', placeholder: 'status' },
          {
            field: 'op',
            title: 'Operator',
            widget: 'select',
            options: [
              { value: 'eq', label: 'eq' },
              { value: 'ne', label: 'ne' },
              { value: 'gt', label: 'gt' },
              { value: 'gte', label: 'gte' },
              { value: 'lt', label: 'lt' },
              { value: 'lte', label: 'lte' },
              { value: 'in', label: 'in' },
              { value: 'nin', label: 'nin' },
              { value: 'exists', label: 'exists' },
              { value: 'contains', label: 'contains' },
            ],
          },
          { field: 'value', title: 'Value', widget: 'json', placeholder: '"active"' },
        ],
      },
      'ui:help': 'Value is JSON or a ${...} template; use an array for in and nin.',
    },
    sort: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        layout: 'table',
        addLabel: 'Add sort',
        emptyText: 'No sort order.',
        columns: [
          { field: 'field', title: 'Field', widget: 'text', placeholder: 'createdAt' },
          {
            field: 'direction',
            title: 'Direction',
            widget: 'select',
            options: [
              { value: 'asc', label: 'Ascending' },
              { value: 'desc', label: 'Descending' },
            ],
          },
        ],
      },
      'ui:help': 'Applied in order.',
    },
    limit: { 'ui:help': 'Maximum hits to return.' },
    offset: { 'ui:help': 'Hits to skip.' },
    documents: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 8 },
      'ui:help': 'A JSON array of documents to add or update; at least one.',
    },
  },
  tags: ['integration', 'search', 'index'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'FIND',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0x5c6bc0, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 3 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
