import React from 'react';
import JsonEditorWidget from '../widgets/JsonEditorWidget';

/**
 * A property with no single JSON Schema type, such as a workflow value that
 * may be an object, a number or a ${...} template, has no field of its own in
 * either form engine. `ui:field: 'JsonValueField'` edits it as JSON, keeping
 * text that is not JSON as a string.
 */
const JsonValueField: React.FC<any> = (props) => {
  const { uiSchema = {}, ...rest } = props;
  const options = { ...(uiSchema['ui:options'] || {}), allowText: true };
  // The field template already prints the schema description below the field.
  return (
    <JsonEditorWidget
      helperText="JSON, or plain text such as ${variables.name}"
      {...rest}
      uiSchema={{ ...uiSchema, 'ui:options': options }}
    />
  );
};

export default JsonValueField;
