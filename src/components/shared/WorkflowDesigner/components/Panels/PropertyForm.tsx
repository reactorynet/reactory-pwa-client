import { useReactory } from "@reactory/client-core/api";
import {
  PropertyFormProps,
  WorkflowStepDefinition,
} from '../../types';
import { ReactoryForm } from '@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm';

export default function PropertyForm(props: Readonly<PropertyFormProps>) {
  const {
    step,
    stepDefinition,
    mode,
    errors,
    warnings,
    readonly,
    onPropertyChange,
    onStepUpdate,
  } = props;

  const reactory = useReactory();
  const { React } = reactory.getComponents<{
    React: Reactory.React
  }>(["react.React"]);

  const { useMemo: useMemoReact, useCallback: useCallbackReact, useRef: useRefReact } = React;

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
  const formData = useMemoReact(() => {
    if (mode === 'inputs') {
      const inputs = step.inputs || {};
      return { ...inputs };
    }

    // Config mode — read from step.config
    const configObj = typeof step.config === 'object' && step.config !== null ? step.config : {};
    const parsedConfig = typeof step.config === 'string' ? (() => { try { return JSON.parse(step.config); } catch { return {}; } })() : configObj;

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
  }, [step.inputs, step.config, step.name, mode]);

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

  // Handle form submission — rebuilds the full step from submitted formData
  // and propagates it up via onStepUpdate so the designer state is updated.
  const handleFormSubmit = useCallbackReact((submitData: any) => {
    const step = stepRef.current;
    if (!step || readonly || !onStepUpdate) return;

    const submittedFormData: Record<string, unknown> =
      submitData?.formData ?? submitData ?? {};

    if (mode === 'inputs') {
      // Inputs mode — write directly to step.inputs
      const updatedStep: WorkflowStepDefinition = {
        ...step,
        inputs: { ...submittedFormData },
      };
      onStepUpdate(updatedStep);
    } else {
      // Config mode — extract name separately, rest goes to step.config
      const { name, ...configData } = submittedFormData;

      const updatedStep: WorkflowStepDefinition = {
        ...step,
        ...(name !== undefined ? { name: String(name) } : {}),
        config: { ...(typeof step.config === 'string' ? (() => { try { return JSON.parse(step.config as string); } catch { return {}; } })() : (step.config || {})), ...configData },
        properties: { ...(step.properties || {}), ...configData },
      };

      onStepUpdate(updatedStep);
    }
  }, [readonly, onStepUpdate, mode]);

  // Live onChange — calls onPropertyChange for each field that has changed.
  // Only used when a caller supplies onPropertyChange for field-level reactivity.
  const handleFormChange = useCallbackReact((data: { formData: Record<string, unknown> }) => {
    if (!data?.formData) return;

    const step = stepRef.current;
    const newData = data.formData;
    const dataBag = mode === 'inputs' ? (step.inputs || {}) : (step.config || {});

    Object.entries(newData).forEach(([key, value]) => {
      const currentValue = (mode === 'config' && key === 'name') ? step.name : dataBag[key];
      if (currentValue !== value) {
        onPropertyChange(key, value);
      }
    });
  }, [mode, onPropertyChange]);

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
      key={`${step.id}_${mode}`}
      formDef={formDefinition}
      data={formData}
      onSubmit={handleFormSubmit}
    />
  ) : null), [step.id, mode, formDefinition, formData, handleFormSubmit]);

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
    <div style={{ padding: '0 16px' }}>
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

