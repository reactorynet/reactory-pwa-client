import { useReactory } from "@reactory/client-core/api";
import { isEqual } from 'lodash';
import {
  PropertyFormProps,
  WorkflowStepDefinition,
} from '../../types';
import { ReactoryForm } from '@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm';

type FormValues = Record<string, unknown>;

// Long enough that a burst of typing becomes one undo entry, short enough that
// the designer follows the field while the user is still looking at it.
const COMMIT_DELAY_MS = 500;

// The form shows each of these pairs as one value (see stepFormData). An edit
// to one is written to the other as well when the step already stores it,
// because the runtime may read either name first.
const CONFIG_KEY_ALIASES: Record<string, string> = {
  args: 'arguments',
  arguments: 'args',
  cwd: 'workingDirectory',
  workingDirectory: 'cwd',
  env: 'environment',
  environment: 'env',
};

/**
 * The edits of one step in one tab. The form reports schema defaults it fills
 * in, and the reset that follows each commit, through the same onChange as a
 * user edit, so only the fields that differ from `baseline` are written, and
 * nothing is written until the user has touched the form.
 */
interface EditSession {
  key: string;
  mode: PropertyFormProps['mode'];
  step: WorkflowStepDefinition;
  baseline: FormValues;
  latest: FormValues | null;
  interacted: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

const isFormValues = (value: unknown): value is FormValues =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parseStepConfig = (config: unknown): FormValues => {
  if (typeof config === 'string') {
    try {
      const parsed: unknown = JSON.parse(config);
      return isFormValues(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isFormValues(config) ? { ...config } : {};
};

/** The values the form shows for a step: its inputs, or its name and config. */
const stepFormData = (step: WorkflowStepDefinition, mode: PropertyFormProps['mode']): FormValues => {
  if (mode === 'inputs') return { ...(step.inputs || {}) };

  const parsedConfig = parseStepConfig(step.config);
  // Normalize property aliases for cli_command and other steps
  const args = parsedConfig.args ?? parsedConfig.arguments ?? [];
  const cwd = parsedConfig.cwd ?? parsedConfig.workingDirectory ?? '';
  const env = parsedConfig.env ?? parsedConfig.environment ?? {};

  return {
    name: step.name,
    ...parsedConfig,
    args,
    arguments: args,
    cwd,
    workingDirectory: cwd,
    env,
    environment: env,
  };
};

const buildStepUpdate = (
  step: WorkflowStepDefinition,
  mode: PropertyFormProps['mode'],
  baseline: FormValues,
  next: FormValues,
): WorkflowStepDefinition | null => {
  // A field is written only when it differs from what the form last reported
  // and from what the form shows for the stored step. After each commit the
  // form resets to the step and reports it again, aliases filled in, and that
  // report is not an edit.
  const shown = stepFormData(step, mode);
  const changed = Object.keys(next)
    .filter((key) => key !== '__proto__' && key !== 'constructor' && key !== 'prototype')
    .filter((key) => !isEqual(next[key], baseline[key]) && !isEqual(next[key], shown[key]));
  if (changed.length === 0) return null;

  if (mode === 'inputs') {
    const inputs: FormValues = { ...(step.inputs || {}) };
    changed.forEach((key) => { inputs[key] = next[key]; });
    return { ...step, inputs };
  }

  const storedConfig = parseStepConfig(step.config);
  const config: FormValues = { ...storedConfig };
  const properties: FormValues = { ...(step.properties || {}) };
  let name = step.name;
  const write = (key: string, value: unknown) => {
    config[key] = value;
    properties[key] = value;
  };

  changed.forEach((key) => {
    if (key === 'name') {
      name = next.name === undefined || next.name === null ? '' : String(next.name);
      return;
    }
    write(key, next[key]);
    const alias = CONFIG_KEY_ALIASES[key];
    if (alias && !changed.includes(alias) && Object.prototype.hasOwnProperty.call(storedConfig, alias)) {
      write(alias, next[key]);
    }
  });

  return { ...step, name, config, properties };
};

export default function PropertyForm(props: Readonly<PropertyFormProps>) {
  const {
    step,
    stepDefinition,
    mode,
    errors,
    warnings,
    readonly,
    onStepUpdate,
  } = props;

  const reactory = useReactory();
  const { React } = reactory.getComponents<{
    React: Reactory.React
  }>(["react.React"]);

  const {
    useMemo: useMemoReact,
    useCallback: useCallbackReact,
    useEffect: useEffectReact,
    useRef: useRefReact,
  } = React;

  // A moved step is a new object with the same config, inputs and name; the
  // form only depends on those, so it reads the rest of the step from here.
  const stepRef = useRefReact(step);
  stepRef.current = step;

  // Build form schema from step definition based on mode
  const formSchema = useMemoReact(() => {
    if (!stepDefinition) return null;
    if (mode === 'inputs') return stepDefinition.inputsSchema || null;
    return stepDefinition.propertySchema;
  }, [stepDefinition, mode]);

  // Build UI schema from step definition based on mode
  const formUiSchema = useMemoReact(() => {
    if (!stepDefinition) return {};
    if (mode === 'inputs') return stepDefinition.inputsUiSchema || {};
    if (stepDefinition.uiSchema) {
      return stepDefinition.uiSchema;
    }
    return {};
  }, [stepDefinition, mode]);

  // Current form data — reads from config or inputs based on mode
  const formData = useMemoReact(
    () => stepFormData(stepRef.current, mode),
    [step.inputs, step.config, step.name, mode],
  );

  // Build the form definition — kept in sync with step.type so switching steps
  // picks up the new schema and uiSchema.
  const formDefinition: Reactory.Forms.IReactoryForm | null = useMemoReact(() => {
    if (!formSchema) return null;
    const safeName = (step.type || 'unknown').replace(/[^a-zA-Z0-9_]/g, '_');
    return {
      id: `workflowEditor.${safeName}_${mode}@1.0.0`,
      name: `${safeName}_${mode}`,
      nameSpace: 'workflowEditor',
      version: '1.0.0',
      schema: formSchema as Reactory.Schema.AnySchema,
      uiSchema: formUiSchema as Reactory.Schema.IUISchema,
    };
  }, [step.type, mode, formSchema, formUiSchema]);

  const sessionKey = `${step.id}_${mode}`;
  const sessionRef = useRefReact<EditSession | null>(null);
  const commitTargetRef = useRefReact({ onStepUpdate, readonly });
  commitTargetRef.current = { onStepUpdate, readonly };

  // A session that is replaced stays reachable from its own timer and from the
  // effect cleanup below, so an edit still pending for the previous step is
  // committed to that step, not to the one now selected.
  const sessionFor = useCallbackReact((): EditSession => {
    const current = sessionRef.current;
    if (current && current.key === sessionKey) return current;
    const created: EditSession = {
      key: sessionKey,
      mode,
      step: stepRef.current,
      baseline: formData,
      latest: null,
      interacted: false,
      timer: null,
    };
    sessionRef.current = created;
    return created;
  }, [sessionKey, mode, formData]);

  const commitSession = useCallbackReact((session: EditSession | null) => {
    if (!session) return;
    if (session.timer) {
      clearTimeout(session.timer);
      session.timer = null;
    }
    const next = session.latest;
    session.latest = null;
    const { onStepUpdate: commitStep, readonly: isReadonly } = commitTargetRef.current;
    if (!next || isReadonly || !commitStep) return;

    const updatedStep = buildStepUpdate(session.step, session.mode, session.baseline, next);
    session.baseline = next;
    if (!updatedStep) return;
    session.step = updatedStep;
    commitStep(updatedStep);
  }, []);

  const handleFormChange = useCallbackReact((nextFormData: unknown) => {
    if (!isFormValues(nextFormData)) return;
    const session = sessionFor();
    session.step = stepRef.current;
    if (!session.interacted) {
      session.baseline = nextFormData;
      return;
    }
    session.latest = nextFormData;
    if (session.timer) clearTimeout(session.timer);
    session.timer = setTimeout(() => commitSession(session), COMMIT_DELAY_MS);
  }, [sessionFor, commitSession]);

  // A submit is the user's own action, so it commits even when no input event
  // reached the wrapper first.
  const handleFormSubmit = useCallbackReact((submittedFormData: unknown) => {
    sessionFor().interacted = true;
    handleFormChange(submittedFormData);
    commitSession(sessionRef.current);
  }, [sessionFor, handleFormChange, commitSession]);

  const handleUserInput = useCallbackReact(() => {
    sessionFor().interacted = true;
  }, [sessionFor]);

  const handleBlur = useCallbackReact(() => {
    commitSession(sessionRef.current);
  }, [commitSession]);

  // Read through a ref so the effect runs once per step and tab, not on every
  // render that rebuilds sessionFor; its cleanup commits that session's edit.
  const sessionForRef = useRefReact(sessionFor);
  sessionForRef.current = sessionFor;

  useEffectReact(() => {
    const session = sessionForRef.current();
    return () => commitSession(session);
  }, [sessionKey, commitSession]);

  // Transform validation errors to the format expected by ReactoryForm
  const formErrors = useMemoReact(() => {
    if (!errors || errors.length === 0) return undefined;

    const formErrorList: Array<{ property: string; message: string; stack: string }> = [];

    errors.forEach(error => {
      const path = error.path || [];
      const pathString = Array.isArray(path) ? path.join('.') : String(path);
      const property = pathString ? `.${pathString}` : '';
      formErrorList.push({ property, message: error.message, stack: error.message });
    });

    return formErrorList.length > 0 ? formErrorList : undefined;
  }, [errors]);

  // Re-rendering ReactoryForm is the costly part of the panel. Reusing the
  // element lets React skip it when the panel re-renders for other reasons,
  // such as the step being moved on the canvas.
  // key={step.id} forces React to unmount/remount the form when the selected
  // step changes, ensuring the new schema and uiSchema are applied correctly.
  const form = useMemoReact(() => (formDefinition ? (
    <ReactoryForm
      key={sessionKey}
      formDef={formDefinition}
      data={formData}
      onChange={handleFormChange}
      onSubmit={handleFormSubmit}
    />
  ) : null), [sessionKey, formDefinition, formData, handleFormChange, handleFormSubmit]);

  // All hooks must be called before any conditional return.

  if (!stepDefinition || !formSchema) {
    return (
      <div style={{ padding: 16, textAlign: 'center', color: '#666' }}>
        <p>
          {mode === 'inputs'
            ? 'No inputs schema defined for this step type.'
            : 'No configuration available for this step type.'}
        </p>
        <p style={{ fontSize: '0.9em', marginTop: 8 }}>
          Step Type: {step.type}
        </p>
      </div>
    );
  }

  if (!ReactoryForm || !formDefinition) {
    return (
      <div style={{ padding: 16, textAlign: 'center', color: '#d32f2f' }}>
        <p>ReactoryForm component not available.</p>
        <p style={{ fontSize: '0.9em', marginTop: 8 }}>
          Please ensure core.ReactoryForm@1.0.0 is registered.
        </p>
      </div>
    );
  }
  
  return (
    <div
      style={{ padding: '0 16px' }}
      onChangeCapture={handleUserInput}
      onKeyDownCapture={handleUserInput}
      onMouseDownCapture={handleUserInput}
      onBlur={handleBlur}
    >
      {form}

      {/* Show warnings if any */}
      {warnings && warnings.length > 0 && (
        <div style={{
          marginTop: 16,
          padding: 12,
          backgroundColor: '#fff3e0',
          borderLeft: '4px solid #ff9800',
          borderRadius: 4
        }}>
          <div style={{ fontWeight: 'bold', marginBottom: 8, color: '#e65100' }}>
            ⚠️ Warnings
          </div>
          {warnings.map((warning, index) => (
            <div key={index} style={{ fontSize: '0.9em', color: '#e65100', marginTop: 4 }}>
              • {warning.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

