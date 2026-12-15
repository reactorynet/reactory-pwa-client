import React from 'react';
import { render, act } from '@testing-library/react';
import { createMockReactorySDK } from '../../../../../reactory/form-engine/testing/mockReactorySDK';
import PropertyForm from '../PropertyForm';
import {
  PortType,
  PropertyFormProps,
  StepDefinition,
  WorkflowStepDefinition,
} from '../../../types';

interface FormProps {
  data: Record<string, unknown>;
  onSubmit: (formData: Record<string, unknown>) => void;
}

const mockFormRenders: FormProps[] = [];
const mockSdk = Object.assign(createMockReactorySDK(), {
  getComponents: () => ({ React }),
});

jest.mock('@reactory/client-core/api', () => ({
  useReactory: () => mockSdk,
}));

jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => ({
  ReactoryForm: (props: FormProps) => {
    mockFormRenders.push(props);
    return null;
  },
}));

const stepDefinition = {
  id: 'cli_command',
  name: 'CLI Command',
  propertySchema: { type: 'object', properties: { command: { type: 'string' } } },
} as unknown as StepDefinition;

const step: WorkflowStepDefinition = {
  id: 'guard',
  name: 'Guard inputs',
  type: 'cli_command',
  position: { x: 100, y: 100 },
  size: { width: 200, height: 100 },
  config: { command: 'node' },
  inputs: {},
  properties: { command: 'node' },
  inputPorts: [{ id: 'guard_in', name: 'in', type: PortType.CONTROL_INPUT, position: { x: 0, y: 0 } }],
  outputPorts: [{ id: 'guard_out', name: 'out', type: PortType.CONTROL_OUTPUT, position: { x: 0, y: 0 } }],
};

function makeProps(overrides: Partial<PropertyFormProps> = {}): PropertyFormProps {
  return {
    step,
    stepDefinition,
    mode: 'config',
    errors: [],
    warnings: [],
    expandedSections: new Set(['basic']),
    readonly: false,
    onPropertyChange: jest.fn(),
    onSectionToggle: jest.fn(),
    onStepUpdate: jest.fn(),
    ...overrides,
  };
}

// The form mounts once the browser has painted the selection (see
// PropertyForm.mount.test.tsx); a frame and a task later it is there.
const mountForm = () => act(() => {
  jest.advanceTimersByTime(20);
});

describe('PropertyForm', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockFormRenders.length = 0;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('does not re-render the form when the step only moved', () => {
    const props = makeProps();
    const { rerender } = render(<PropertyForm {...props} />);
    mountForm();
    expect(mockFormRenders).toHaveLength(1);

    const moved = { ...step, position: { x: 400, y: 260 } };
    rerender(<PropertyForm {...props} step={moved} errors={[]} />);

    expect(mockFormRenders).toHaveLength(1);
  });

  it('re-renders the form with the new data when the configuration changes', () => {
    const props = makeProps();
    const { rerender } = render(<PropertyForm {...props} />);
    mountForm();

    rerender(<PropertyForm {...props} step={{ ...step, config: { command: 'npm' } }} />);

    expect(mockFormRenders).toHaveLength(2);
    expect(mockFormRenders[1].data).toMatchObject({ name: 'Guard inputs', command: 'npm' });
  });

  it('submits against the latest step even when the form was not re-rendered', () => {
    const props = makeProps();
    const { rerender } = render(<PropertyForm {...props} />);
    mountForm();
    const moved = { ...step, position: { x: 400, y: 260 } };
    rerender(<PropertyForm {...props} step={moved} />);

    act(() => { mockFormRenders[0].onSubmit({ name: 'Guard', command: 'npm' }); });

    expect(props.onStepUpdate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Guard',
      position: { x: 400, y: 260 },
      config: { command: 'npm' },
    }));
  });
});
