import React from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useReactory } from '@reactory/client-core/api';
import {
  createMockReactorySDK,
  MockReactorySDK,
} from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';
import PropertyForm from '../PropertyForm';
import { PropertyFormProps, StepDefinition, WorkflowStepDefinition } from '../../../types';

jest.mock('@reactory/client-core/api', () => ({
  useReactory: jest.fn(),
}));

// Stands in for ReactoryForm with the behaviour PropertyForm depends on: the
// form reports schema defaults it fills in on mount through onChange (as rjsf
// does), reports each edit as onChange(formData, errorSchema, errors), and
// resets to the `data` prop whenever that prop changes (as useDataManager does).
jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => {
  const ReactActual = jest.requireActual('react');
  type FakeProps = {
    formDef: { schema: { properties?: Record<string, { default?: unknown }> } };
    data: Record<string, unknown>;
    onChange?: (formData: Record<string, unknown>, errorSchema: unknown, errors: unknown[]) => void;
    onSubmit?: (formData: Record<string, unknown>) => void;
  };
  const FakeReactoryForm = ({ formDef, data, onChange, onSubmit }: FakeProps) => {
    const [formData, setFormData] = ReactActual.useState(data);
    const fields = Object.keys(formDef.schema.properties || {});

    ReactActual.useEffect(() => {
      setFormData(data);
    }, [data]);

    ReactActual.useEffect(() => {
      const defaults: Record<string, unknown> = {};
      Object.entries(formDef.schema.properties || {}).forEach(([key, property]) => {
        if (property.default !== undefined && data[key] === undefined) defaults[key] = property.default;
      });
      if (Object.keys(defaults).length > 0) onChange?.({ ...data, ...defaults }, {}, []);
    }, []);

    return (
      <form
        onSubmit={(event: React.FormEvent) => {
          event.preventDefault();
          onSubmit?.(formData);
        }}
      >
        {fields.map((key) => (
          <input
            key={key}
            aria-label={key}
            value={String(formData[key] ?? '')}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              const next = { ...formData, [key]: event.target.value };
              setFormData(next);
              onChange?.(next, {}, []);
            }}
          />
        ))}
      </form>
    );
  };
  return { ReactoryForm: FakeReactoryForm };
});

const COMMIT_DELAY_MS = 500;

const stepDefinition = {
  id: 'cli_command',
  name: 'CLI Command',
  propertySchema: {
    type: 'object',
    properties: {
      name: { type: 'string' },
      command: { type: 'string' },
      cwd: { type: 'string' },
      shell: { type: 'string', default: 'bash' },
    },
  },
  inputsSchema: {
    type: 'object',
    properties: {
      url: { type: 'string' },
    },
  },
} as unknown as StepDefinition;

const makeStep = (overrides: Partial<WorkflowStepDefinition> = {}): WorkflowStepDefinition => ({
  id: 'fetch',
  name: 'Fetch data',
  type: 'cli_command',
  position: { x: 120, y: 80 },
  size: { width: 200, height: 80 },
  properties: {},
  config: { command: 'ls' },
  inputs: {},
  inputPorts: [],
  outputPorts: [],
  ...overrides,
});

describe('<PropertyForm /> step edits', () => {
  let sdk: MockReactorySDK;
  let onStepUpdate: jest.Mock;

  const renderForm = (overrides: Partial<PropertyFormProps> = {}) => {
    const props: PropertyFormProps = {
      step: makeStep(),
      stepDefinition,
      mode: 'config',
      errors: [],
      warnings: [],
      expandedSections: new Set<string>(),
      readonly: false,
      onPropertyChange: jest.fn(),
      onSectionToggle: jest.fn(),
      onStepUpdate,
      ...overrides,
    };
    const utils = render(<PropertyForm {...props} />);
    return {
      ...utils,
      rerenderWith: (next: Partial<PropertyFormProps>) =>
        utils.rerender(<PropertyForm {...props} {...next} />),
    };
  };

  const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

  const settle = () => act(() => {
    jest.advanceTimersByTime(COMMIT_DELAY_MS);
  });

  beforeEach(() => {
    jest.useFakeTimers();
    sdk = createMockReactorySDK();
    sdk.getComponents = jest.fn(() => ({ React })) as MockReactorySDK['getComponents'];
    (useReactory as jest.Mock).mockReturnValue(sdk);
    onStepUpdate = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('commits nothing when a step is shown and the form fills in schema defaults', () => {
    renderForm();
    settle();

    expect(onStepUpdate).not.toHaveBeenCalled();
  });

  it('commits a burst of typing in the name as one step update once it settles', async () => {
    const user = setup();
    renderForm();

    await user.type(screen.getByLabelText('name'), ' now');
    expect(onStepUpdate).not.toHaveBeenCalled();

    settle();

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    const updated: WorkflowStepDefinition = onStepUpdate.mock.calls[0][0];
    expect(updated.id).toBe('fetch');
    expect(updated.name).toBe('Fetch data now');
    expect(updated.config).toEqual({ command: 'ls' });
  });

  it('commits a pending edit as soon as focus leaves the field', async () => {
    const user = setup();
    renderForm();

    await user.type(screen.getByLabelText('command'), ' -la');
    await user.tab();

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    expect(onStepUpdate.mock.calls[0][0].config).toEqual({ command: 'ls -la' });

    settle();
    expect(onStepUpdate).toHaveBeenCalledTimes(1);
  });

  it('writes only the edited config field, keeping an alias the step already stores in step', async () => {
    const user = setup();
    renderForm({ step: makeStep({ config: { command: 'ls', workingDirectory: '/tmp' } }) });

    const cwd = screen.getByLabelText('cwd');
    await user.clear(cwd);
    await user.type(cwd, '/srv');
    settle();

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    const updated: WorkflowStepDefinition = onStepUpdate.mock.calls[0][0];
    expect(updated.config).toEqual({ command: 'ls', cwd: '/srv', workingDirectory: '/srv' });
    expect(updated.properties).toEqual({ cwd: '/srv', workingDirectory: '/srv' });
    expect(updated.name).toBe('Fetch data');
  });

  it('commits the pending edit when Enter submits the form, without writing unedited fields', async () => {
    const user = setup();
    // Enter submits a form only when it has a single text field.
    const nameOnly = {
      ...stepDefinition,
      propertySchema: { type: 'object', properties: { name: { type: 'string' } } },
    } as unknown as StepDefinition;
    renderForm({ stepDefinition: nameOnly });

    await user.type(screen.getByLabelText('name'), '!{Enter}');

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    const updated: WorkflowStepDefinition = onStepUpdate.mock.calls[0][0];
    expect(updated.name).toBe('Fetch data!');
    expect(updated.config).toEqual({ command: 'ls' });
  });

  it('writes inputs-tab edits to step.inputs', async () => {
    const user = setup();
    renderForm({ mode: 'inputs', step: makeStep({ inputs: { url: 'https://a.test' } }) });

    await user.type(screen.getByLabelText('url'), '/v2');
    settle();

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    const updated: WorkflowStepDefinition = onStepUpdate.mock.calls[0][0];
    expect(updated.inputs).toEqual({ url: 'https://a.test/v2' });
    expect(updated.config).toEqual({ command: 'ls' });
    expect(updated.name).toBe('Fetch data');
  });

  it('commits a pending edit to its own step when another step is selected', async () => {
    const user = setup();
    const { rerenderWith } = renderForm();

    await user.type(screen.getByLabelText('name'), ' A');
    rerenderWith({ step: makeStep({ id: 'other', name: 'Other step', config: { command: 'pwd' } }) });

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    expect(onStepUpdate.mock.calls[0][0]).toMatchObject({ id: 'fetch', name: 'Fetch data A' });

    settle();
    expect(onStepUpdate).toHaveBeenCalledTimes(1);
  });

  it('commits nothing while readonly', async () => {
    const user = setup();
    renderForm({ readonly: true });

    await user.type(screen.getByLabelText('name'), ' now');
    await user.tab();
    settle();

    expect(onStepUpdate).not.toHaveBeenCalled();
  });
});
