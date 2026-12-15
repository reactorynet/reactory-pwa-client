import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { createMockReactorySDK } from '../../../../../reactory/form-engine/testing/mockReactorySDK';
import PropertyForm from '../PropertyForm';
import {
  PropertyFormProps,
  StepDefinition,
  WorkflowStepDefinition,
} from '../../../types';

interface FormProps {
  data: Record<string, unknown>;
  onChange?: (formData: Record<string, unknown>) => void;
}

const mockFormMounts: string[] = [];
const mockFormRenders: FormProps[] = [];
const mockSdk = Object.assign(createMockReactorySDK(), {
  getComponents: () => ({ React }),
});

jest.mock('@reactory/client-core/api', () => ({
  useReactory: () => mockSdk,
}));

jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => {
  const ReactActual = jest.requireActual('react');
  const FakeReactoryForm = (props: FormProps) => {
    mockFormRenders.push(props);
    ReactActual.useEffect(() => {
      mockFormMounts.push(String(props.data.name));
    }, []);
    return (
      <input
        aria-label="name"
        value={String(props.data.name ?? '')}
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
          props.onChange?.({ ...props.data, name: event.target.value });
        }}
      />
    );
  };
  return { ReactoryForm: FakeReactoryForm };
});

// A frame (16 ms) and the task right after it, which the fake clock runs 1 ms later.
const FRAME_MS = 20;

const stepDefinition = {
  id: 'cli_command',
  name: 'CLI Command',
  propertySchema: { type: 'object', properties: { name: { type: 'string' } } },
  inputsSchema: { type: 'object', properties: { url: { type: 'string' } } },
} as unknown as StepDefinition;

const makeStep = (id: string, name: string): WorkflowStepDefinition => ({
  id,
  name,
  type: 'cli_command',
  position: { x: 0, y: 0 },
  size: { width: 200, height: 80 },
  properties: {},
  config: {},
  inputs: {},
  inputPorts: [],
  outputPorts: [],
});

const stepA = makeStep('a', 'Step A');
const stepB = makeStep('b', 'Step B');
const stepC = makeStep('c', 'Step C');

const nextFrame = () => act(() => {
  jest.advanceTimersByTime(FRAME_MS);
});

const placeholder = () => screen.queryByRole('status', { name: 'Loading step properties' });

describe('<PropertyForm /> deferred form mount', () => {
  let onStepUpdate: jest.Mock;

  const renderForm = (step: WorkflowStepDefinition) => {
    const props: PropertyFormProps = {
      step,
      stepDefinition,
      mode: 'config',
      errors: [],
      warnings: [],
      expandedSections: new Set<string>(),
      readonly: false,
      onPropertyChange: jest.fn(),
      onSectionToggle: jest.fn(),
      onStepUpdate,
    };
    const utils = render(<PropertyForm {...props} />);
    return {
      select: (next: WorkflowStepDefinition, overrides: Partial<PropertyFormProps> = {}) =>
        utils.rerender(<PropertyForm {...props} step={next} {...overrides} />),
    };
  };

  beforeEach(() => {
    jest.useFakeTimers();
    mockFormMounts.length = 0;
    mockFormRenders.length = 0;
    onStepUpdate = jest.fn();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows a placeholder when a step is selected and mounts its form on the next frame', () => {
    renderForm(stepA);

    expect(placeholder()).not.toBeNull();
    expect(mockFormRenders).toHaveLength(0);

    nextFrame();

    expect(placeholder()).toBeNull();
    expect(mockFormMounts).toEqual(['Step A']);
    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step A');
  });

  it('swaps the shown form for the placeholder in the same render that selects another step', () => {
    const { select } = renderForm(stepA);
    nextFrame();
    const rendersOfA = mockFormRenders.length;

    select(stepB);

    expect(placeholder()).not.toBeNull();
    expect(screen.queryByLabelText('name')).toBeNull();
    expect(mockFormRenders).toHaveLength(rendersOfA);

    nextFrame();

    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step B');
  });

  it('mounts only the last step\'s form when steps are selected faster than a frame', () => {
    const { select } = renderForm(stepA);
    select(stepB);
    select(stepC);

    nextFrame();
    act(() => {
      jest.advanceTimersByTime(500);
    });

    expect(mockFormMounts).toEqual(['Step C']);
    expect(mockFormRenders.every((props) => props.data.name === 'Step C')).toBe(true);
    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step C');
  });

  it('mounts the selected step\'s form, not a stale one, after a quick switch away and back', () => {
    const { select } = renderForm(stepA);
    nextFrame();
    select(stepB);
    select(stepA);

    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step A');
    nextFrame();
    expect(mockFormMounts).toEqual(['Step A', 'Step A']);
    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step A');
  });

  it('defers the form again when the panel switches to the inputs tab', () => {
    const { select } = renderForm(stepA);
    nextFrame();

    select(stepA, { mode: 'inputs' });

    expect(placeholder()).not.toBeNull();
    nextFrame();
    expect(placeholder()).toBeNull();
  });

  it('mounts the form on a page that runs no animation frames', () => {
    jest.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    renderForm(stepA);

    nextFrame();
    expect(placeholder()).not.toBeNull();

    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(screen.getByLabelText('name')).toHaveProperty('value', 'Step A');
  });

  it('commits an edit made in a deferred form to the step it shows', () => {
    const { select } = renderForm(stepA);
    select(stepB);
    nextFrame();

    const field = screen.getByLabelText('name');
    act(() => {
      field.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
      mockFormRenders[mockFormRenders.length - 1].onChange?.({ name: 'Step B renamed' });
      jest.advanceTimersByTime(500);
    });

    expect(onStepUpdate).toHaveBeenCalledTimes(1);
    expect(onStepUpdate.mock.calls[0][0]).toMatchObject({ id: 'b', name: 'Step B renamed' });
  });
});
