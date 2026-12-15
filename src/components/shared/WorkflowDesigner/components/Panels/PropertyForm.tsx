import { useReactory } from "@reactory/client-core/api";
import { isEqual } from 'lodash';
import { Box } from '@mui/material';
import {
  PropertyFormProps,
  WorkflowStepDefinition,
} from '../../types';
import { ReactoryForm } from '@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm';
import { schemaFieldKeys } from '../Steps/conditionalFields';

type FormValues = Record<string, unknown>;

// Long enough that a burst of typing becomes one undo entry, short enough that
// the designer follows the field while the user is still looking at it.
const COMMIT_DELAY_MS = 500;

type ConfigAliases = Record<string, string[]>;

/** How a step's config maps onto its form; see StepDefinition. */
export interface FormBinding {
  aliases?: ConfigAliases;
  folds?: ConfigAliases;
  itemAliases?: Record<string, ConfigAliases>;
  freeformField?: string;
  schemaKeys?: string[];
}

// Shown by every step's form (STEP_SETTINGS), never as a free-form key.
const SETTINGS_KEYS = ['enabled', 'continueOnError'];

const hasValue = (config: FormValues, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(config, key) && config[key] !== undefined;

/**
 * The edits of one step in one tab. The form reports schema defaults it fills
 * in, and the reset that follows each commit, through the same onChange as a
 * user edit, so only the fields that differ from `baseline` are written, and
 * nothing is written until the user has touched the form.
 */
interface EditSession {
  key: string;
  mode: PropertyFormProps['mode'];
  binding: FormBinding;
  step: WorkflowStepDefinition;
  baseline: FormValues;
  latest: FormValues | null;
  interacted: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

// Mounting a step's ReactoryForm takes several frames' worth of work. Waiting
// until the browser has painted lets the selection and the panel header show
// first. The animation frame runs just before that paint and the timeout just
// after it. Hidden pages run no animation frames, so the fallback timeout
// mounts the form there.
const FORM_MOUNT_FALLBACK_MS = 100;

const afterNextPaint = (callback: () => void): (() => void) => {
  let done = false;
  let afterPaint: ReturnType<typeof setTimeout> | null = null;
  const run = () => {
    if (done) return;
    done = true;
    callback();
  };
  const frame = requestAnimationFrame(() => {
    afterPaint = setTimeout(run, 0);
  });
  const fallback = setTimeout(run, FORM_MOUNT_FALLBACK_MS);
  return () => {
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(fallback);
    if (afterPaint !== null) clearTimeout(afterPaint);
  };
};

const placeholderBarSx = (height: number) => ({
  height,
  mt: 2,
  borderRadius: 1,
  bgcolor: 'action.hover',
});

const isFormValues = (value: unknown): value is FormValues =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * The form edits a step in the open workflow; nothing is sent anywhere until
 * the workflow itself is saved, so the button says Update rather than the form
 * default, Submit. A step definition can still set its own submitProps.
 */
export const withUpdateButton = (uiSchema: Record<string, unknown>): Record<string, unknown> => {
  const options = isFormValues(uiSchema['ui:options']) ? uiSchema['ui:options'] : {};
  const submitProps = isFormValues(options.submitProps) ? options.submitProps : {};
  return {
    ...uiSchema,
    'ui:options': {
      ...options,
      submitProps: {
        text: 'Update',
        tooltip: 'Apply these changes to the step',
        variant: 'contained',
        ...submitProps,
      },
    },
  };
};

// Every step can be switched off or allowed to fail; the YAML keeps these on
// the step itself rather than in its config.
const STEP_SETTINGS: Record<string, Record<string, unknown>> = {
  enabled: { type: 'boolean', title: 'Enabled', default: true },
  continueOnError: { type: 'boolean', title: 'Continue on error', default: false },
};

// Help rather than a schema description: a checkbox prints its description
// next to the box as well as below it.
const STEP_SETTINGS_HELP: Record<string, string> = {
  enabled: 'A disabled step is skipped when the workflow runs.',
  continueOnError: 'Carry on with the rest of the workflow when this step fails.',
};

// Start and End only mark where the workflow begins and finishes.
const STEPS_WITHOUT_SETTINGS = new Set(['start', 'end']);

/**
 * Adds the settings every step shares to a step's config form, unless the
 * definition declares them itself. A ui:order that lists every field must name
 * them too, or the form refuses to render.
 */
export const withStepSettings = (
  stepType: string,
  schema: Record<string, unknown>,
  uiSchema: Record<string, unknown>,
): { schema: Record<string, unknown>; uiSchema: Record<string, unknown> } => {
  if (STEPS_WITHOUT_SETTINGS.has(stepType)) return { schema, uiSchema };
  const properties = isFormValues(schema.properties) ? schema.properties : {};
  const added = Object.keys(STEP_SETTINGS).filter((key) => !(key in properties));
  if (added.length === 0) return { schema, uiSchema };

  const nextProperties: FormValues = { ...properties };
  const nextUiSchema: Record<string, unknown> = { ...uiSchema };
  added.forEach((key) => {
    nextProperties[key] = STEP_SETTINGS[key];
    nextUiSchema[key] = { 'ui:help': STEP_SETTINGS_HELP[key], ...(isFormValues(uiSchema[key]) ? uiSchema[key] as FormValues : {}) };
  });
  // Named even when the order has '*', so they stay last, below the fields a
  // dependency adds for the chosen operation.
  const order = uiSchema['ui:order'];
  if (Array.isArray(order)) nextUiSchema['ui:order'] = [...order, ...added];
  return { schema: { ...schema, properties: nextProperties }, uiSchema: nextUiSchema };
};

// The form's field template prints a plain label above every field, and a
// Material input prints its own floating label as well. Where the input has
// one, the template's is hidden, so it neither repeats nor overlaps the help
// text of the field above it. The template sets display inline, hence
// !important.
const SINGLE_LABEL_SX = {
  px: 2,
  '& .form-group:has(> .MuiFormControl-root > .MuiInputLabel-root) > label.control-label': { display: 'none !important' },
  '& .form-group:has(> .MuiBox-root > .MuiFormControl-root > .MuiInputLabel-root) > label.control-label': { display: 'none !important' },
  '& .form-group': { mb: 1 },
};

/** The item as the form shows it: each aliased field under one name. */
const aliasItem = (item: FormValues, aliases: ConfigAliases): FormValues => {
  const shown: FormValues = { ...item };
  Object.entries(aliases).forEach(([field, keys]) => {
    const source = keys.find((key) => hasValue(item, key));
    keys.forEach((key) => { delete shown[key]; });
    if (source !== undefined) shown[field] = item[source];
  });
  return shown;
};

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

/**
 * The values the form shows for a step: its inputs, or its name and config.
 * A field with aliases shows the first of its config keys that is set, and the
 * other names are left out so the form holds one value for it.
 */
export const stepFormData = (
  step: WorkflowStepDefinition,
  mode: PropertyFormProps['mode'],
  binding: FormBinding = {},
): FormValues => {
  if (mode === 'inputs') return { ...(step.inputs || {}) };

  const { aliases = {}, folds = {}, itemAliases = {}, freeformField, schemaKeys = [] } = binding;
  const config = parseStepConfig(step.config);
  const shown: FormValues = { ...config };
  Object.entries(folds).forEach(([field, keys]) => {
    const nested: FormValues = isFormValues(config[field]) ? { ...config[field] as FormValues } : {};
    let folded = false;
    keys.forEach((key) => {
      // The runtime reads the top-level key only when the object leaves it unset.
      if (hasValue(config, key) && nested[key] === undefined) {
        nested[key] = config[key];
        folded = true;
      }
      delete shown[key];
    });
    if (folded) shown[field] = nested;
  });
  Object.entries(itemAliases).forEach(([field, itemFieldAliases]) => {
    const items = shown[field];
    if (!Array.isArray(items)) return;
    shown[field] = items.map((item) => (isFormValues(item) ? aliasItem(item, itemFieldAliases) : item));
  });
  Object.entries(aliases).forEach(([field, keys]) => {
    const source = keys.find((key) => hasValue(config, key));
    keys.forEach((key) => { delete shown[key]; });
    if (source !== undefined) shown[field] = config[source];
  });
  if (freeformField) {
    const listed = new Set([...schemaKeys, ...SETTINGS_KEYS, 'name']);
    const rest: FormValues = {};
    Object.keys(shown).forEach((key) => {
      if (listed.has(key) || key === freeformField) return;
      if (shown[key] !== undefined) rest[key] = shown[key];
      delete shown[key];
    });
    shown[freeformField] = rest;
  }
  // The step's own name wins over a config key of the same name, which some
  // steps (todo, task) use for something else and expose under an alias.
  return { ...shown, name: step.name };
};

export const buildStepUpdate = (
  step: WorkflowStepDefinition,
  mode: PropertyFormProps['mode'],
  baseline: FormValues,
  next: FormValues,
  binding: FormBinding = {},
): WorkflowStepDefinition | null => {
  const { aliases = {}, folds = {}, freeformField } = binding;
  // A field is written only when it differs from what the form last reported
  // and from what the form shows for the stored step. After each commit the
  // form resets to the step and reports it again, and that report is not an
  // edit.
  const shown = stepFormData(step, mode, binding);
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
    if (key === freeformField) {
      const before = isFormValues(shown[key]) ? shown[key] as FormValues : {};
      const after = isFormValues(next[key]) ? next[key] as FormValues : {};
      // A key left out of the edited object is removed; undefined tells the
      // YAML save to delete it.
      Object.keys(before).forEach((rest) => { if (!(rest in after)) write(rest, undefined); });
      Object.keys(after).forEach((rest) => write(rest, after[rest]));
      return;
    }
    if (folds[key]) {
      write(key, next[key]);
      // The object now carries what the form showed of them.
      folds[key].forEach((folded) => { if (hasValue(storedConfig, folded)) write(folded, undefined); });
      return;
    }
    const keys = aliases[key];
    if (!keys || keys.length === 0) {
      write(key, next[key]);
      return;
    }
    // The YAML keeps the name it was written with, so the edit goes back to it.
    write(keys.find((alias) => hasValue(storedConfig, alias)) ?? keys[0], next[key]);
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
    useState: useStateReact,
  } = React;

  // A moved step is a new object with the same config, inputs and name; the
  // form only depends on those, so it reads the rest of the step from here.
  const stepRef = useRefReact(step);
  stepRef.current = step;

  const binding: FormBinding = useMemoReact(() => {
    return {
      aliases: stepDefinition?.configAliases || {},
      folds: stepDefinition?.configFolds || {},
      itemAliases: stepDefinition?.configItemAliases || {},
      freeformField: stepDefinition?.freeformConfigField,
      schemaKeys: schemaFieldKeys(stepDefinition?.propertySchema),
    };
  }, [stepDefinition]);

  const { formSchema, formUiSchema } = useMemoReact(() => {
    if (!stepDefinition) return { formSchema: null, formUiSchema: {} };
    if (mode === 'inputs') {
      return {
        formSchema: stepDefinition.inputsSchema || null,
        formUiSchema: withUpdateButton((stepDefinition.inputsUiSchema || {}) as Record<string, unknown>),
      };
    }
    const { schema, uiSchema } = withStepSettings(
      stepDefinition.id,
      stepDefinition.propertySchema as unknown as Record<string, unknown>,
      (stepDefinition.uiSchema || {}) as Record<string, unknown>,
    );
    return { formSchema: schema, formUiSchema: withUpdateButton(uiSchema) };
  }, [stepDefinition, mode]);

  // Current form data — reads from config or inputs based on mode
  const formData = useMemoReact(
    () => stepFormData(stepRef.current, mode, binding),
    [step.inputs, step.config, step.name, mode, binding],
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
      binding,
      step: stepRef.current,
      baseline: formData,
      latest: null,
      interacted: false,
      timer: null,
    };
    sessionRef.current = created;
    return created;
  }, [sessionKey, mode, binding, formData]);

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

    const updatedStep = buildStepUpdate(session.step, session.mode, session.baseline, next, session.binding);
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

  // The session whose form has mounted. A key that differs, even for one
  // render, shows the placeholder, so the form of a step selected earlier is
  // never shown for the one selected now.
  const [mountedKey, setMountedKey] = useStateReact<string | null>(null);
  const formMounted = mountedKey === sessionKey;

  useEffectReact(() => {
    if (formMounted) return undefined;
    // Selecting another step before this fires cancels it, so only the last
    // selection mounts a form.
    return afterNextPaint(() => setMountedKey(sessionKey));
  }, [sessionKey, formMounted]);

  // Stands in for the form until it mounts; about the height of its first fields.
  const formPlaceholder = useMemoReact(() => (
    <div role="status" aria-busy="true" aria-label="Loading step properties">
      <Box sx={placeholderBarSx(40)} />
      <Box sx={placeholderBarSx(40)} />
      <Box sx={placeholderBarSx(80)} />
    </div>
  ), []);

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
    <Box
      sx={SINGLE_LABEL_SX}
      onChangeCapture={handleUserInput}
      onKeyDownCapture={handleUserInput}
      onMouseDownCapture={handleUserInput}
      onBlur={handleBlur}
    >
      {formMounted ? form : formPlaceholder}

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
    </Box>
  );
}

