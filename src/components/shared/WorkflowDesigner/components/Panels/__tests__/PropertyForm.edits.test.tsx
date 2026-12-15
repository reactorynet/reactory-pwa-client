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

// Stands in for ReactoryForm with the behaviour PropertyForm depends on, as
// seen in the running designer: on mount the form normalises the step's values
// (drops nulls, fills schema defaults) and reports that through onChange; it
// reports each edit as onChange(formData, errorSchema, errors); and when the
// `data` prop changes it resets to it and reports it if it differs from what
// the form held.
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
    const mountedRef = ReactActual.useRef(false);
    const fields = Object.keys(formDef.schema.properties || {});

    ReactActual.useEffect(() => {
      if (!mountedRef.current) {
        mountedRef.current = true;
        return;
      }
      if (JSON.stringify(data) === JSON.stringify(formData)) return;
      setFormData(data);
      onChange?.(data, {}, []);
    }, [data]);

    ReactActual.useEffect(() => {
      const normalised: Record<string, unknown> = {};
      Object.entries(data).forEach(([key, value]) => {
        if (value !== null) normalised[key] = value;
      });
      Object.entries(formDef.schema.properties || {}).forEach(([key, property]) => {
        if (property.default !== undefined && normalised[key] === undefined) normalised[key] = property.default;
      });
      if (JSON.stringify(normalised) === JSON.stringify(data)) return;
      setFormData(normalised);
      onChange?.(normalised, {}, []);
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
    mountForm();
    return {
      ...utils,
      rerenderWith: (next: Partial<PropertyFormProps>) =>
        utils.rerender(<PropertyForm {...props} {...next} />),
    };
  };

  const setup = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

  // The form mounts once the browser has painted the selection (see
  // PropertyForm.mount.test.tsx); a frame and a task later it is there.
  const mountForm = () => act(() => {
    jest.advanceTimersByTime(20);
  });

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

  // Applies each commit to the step, as the designer does, so the form resets
  // to the committed step and reports it again.
  const renderWithCommittedStep = (initial: WorkflowStepDefinition) => {
    const commits: WorkflowStepDefinition[] = [];
    const Harness = () => {
      const [step, setStep] = React.useState(initial);
      return (
        <PropertyForm
          step={step}
          stepDefinition={stepDefinition}
          mode="config"
          errors={[]}
          warnings={[]}
          expandedSections={new Set<string>()}
          readonly={false}
          onPropertyChange={jest.fn()}
          onSectionToggle={jest.fn()}
          onStepUpdate={(updated) => {
            commits.push(updated);
            setStep(updated);
          }}
        />
      );
    };
    render(<Harness />);
    mountForm();
    return commits;
  };

  it('does not commit again when the form re-reports the committed step in its stored shape', async () => {
    const user = setup();
    const commits = renderWithCommittedStep(makeStep({ config: { command: 'ls', timeout: null } }));

    await user.type(screen.getByLabelText('name'), ' now');
    settle();
    settle();

    expect(commits).toHaveLength(1);
    expect(commits[0].name).toBe('Fetch data now');
    expect(commits[0].config).toEqual({ command: 'ls', timeout: null });
  });

  it('does not commit the alias the form fills in from an edited field', async () => {
    const user = setup();
    const commits = renderWithCommittedStep(makeStep());

    await user.type(screen.getByLabelText('cwd'), '/srv');
    settle();
    settle();

    expect(commits).toHaveLength(1);
    expect(commits[0].config).toEqual({ command: 'ls', cwd: '/srv' });
  });

  it('commits nothing when a field is changed back before the edit settles', async () => {
    const user = setup();
    renderForm();

    await user.type(screen.getByLabelText('command'), 'x{Backspace}');
    settle();

    expect(onStepUpdate).not.toHaveBeenCalled();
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

  it('writes an aliased field back under the name the step already uses', async () => {
    const user = setup();
    const withAlias = {
      ...stepDefinition,
      configAliases: { cwd: ['cwd', 'workingDirectory'] },
    } as unknown as StepDefinition;
    renderForm({ stepDefinition: withAlias, step: makeStep({ config: { command: 'ls', workingDirectory: '/tmp' } }) });

    const cwd = screen.getByLabelText('cwd');
    expect(cwd).toHaveValue('/tmp');
    await user.clear(cwd);
    await user.type(cwd, '/srv');
    settle();

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    const updated: WorkflowStepDefinition = onStepUpdate.mock.calls[0][0];
    expect(updated.config).toEqual({ command: 'ls', workingDirectory: '/srv' });
    expect(updated.properties).toEqual({ workingDirectory: '/srv' });
    expect(updated.name).toBe('Fetch data');
  });

  it('commits the pending edit when Enter submits the form, without writing unedited fields', async () => {
    const user = setup();
    // Enter submits a form only when it has a single text field.
    const nameOnly = {
      ...stepDefinition,
      // Start gets none of the settings every other step's form adds.
      id: 'start',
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
