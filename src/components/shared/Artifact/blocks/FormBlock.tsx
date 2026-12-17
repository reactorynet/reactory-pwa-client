import React, { useCallback, useMemo, useState } from 'react';
import { Alert } from '@mui/material';
import { ReactoryForm } from '@reactory/client-core/components/reactory/ReactoryForm';
import { createReactoryValidator } from '@reactory/client-core/components/reactory/form-engine/validator/ReactoryValidator';
import { useArtifactContext } from '../ArtifactContext';
import { resolveTemplates } from '../binding';
import { useStable } from '../hooks/useStable';
import { ArtifactBlock } from '../types';

/**
 * A form loads its data again when its parent renders, which would discard what
 * someone is typing. It therefore only renders when its own props change.
 */
const StableForm: React.FC<Record<string, unknown>> = React.memo(
  (props) => React.createElement(ReactoryForm as React.ComponentType<any>, props),
);

const REQUIRED = /^must have required property '(.+)'$/;

/** Says in plain words that a field is required. Other messages name the field already. */
const problemOf = (message: string): string => message.replace(REQUIRED, "'$1' is required");

/**
 * A saved form. With `bindTo` its values become page data that other blocks and
 * data sources can use. Otherwise it submits through its own mutation.
 */
const FormBlock: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const { reactory, scope, setValue } = useArtifactContext();
  const { formId, bindTo, bindOn = 'change' } = block;
  const [problems, setProblems] = useState<string[]>([]);
  const formData = useStable(resolveTemplates(block.formData, scope));
  const validator = useMemo(() => createReactoryValidator({ reactory: reactory as any }), [reactory]);

  // The form's own submit button does not check the schema.
  const handleBeforeSubmit = useCallback((data: unknown) => {
    const schema = (reactory.form(formId) as Reactory.Forms.IReactoryForm | undefined)?.schema;
    if (!schema || typeof schema !== 'object') return true;
    const { errors } = validator.validateFormData(data, schema as any);
    setProblems(errors.map((error) => problemOf(error.stack)));
    return errors.length === 0;
  }, [reactory, formId, validator]);

  const handleChange = useCallback((data: unknown) => {
    setProblems((current) => (current.length > 0 ? [] : current));
    if (bindTo && bindOn === 'change') setValue(bindTo, data);
  }, [bindTo, bindOn, setValue]);

  const handleSubmit = useMemo(
    () => (bindTo ? (data: unknown) => setValue(bindTo, data) : undefined),
    [bindTo, setValue],
  );

  return (
    <>
      <StableForm
        formId={formId}
        // `view` is the form's default, and it finds no mutation to submit with.
        mode={block.mode || 'new'}
        uiSchemaKey={block.uiSchemaKey}
        formData={formData}
        onBeforeSubmit={handleBeforeSubmit}
        onChange={handleChange}
        onSubmit={handleSubmit}
      />
      {problems.length > 0 && (
        <Alert severity="error" sx={{ mt: 1 }}>
          {problems.map((problem) => <div key={problem}>{problem}</div>)}
        </Alert>
      )}
    </>
  );
};

export default FormBlock;
