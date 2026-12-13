import MaterialArrayField from "./MaterialArrayField";
import MaterialBooleanField from "./MaterialBooleanField";
import MaterialDescriptionField from "./MaterialDescriptionField";
import MaterialGridField from './MaterialGridField';
import MaterialNumberfield from "./MaterialNumberfield";
import MaterialObjectField from "./MaterialObjectField";
import MaterialSchemaField from './MaterialSchemaField';
import MaterialStringField from './MaterialStringField';
import MaterialTabbedField from "./MaterialTabbedField";
import MaterialTitleField from "./MaterialTitleField";
import MaterialUnsupportedField from './MaterialUnsupportedField';
import JsonValueField from './JsonValueField';

const fields: Reactory.Forms.IReactoryFields = {
  // @ts-ignore
  ArrayField: MaterialArrayField,
  BooleanField: MaterialBooleanField,
  DescriptionField: MaterialDescriptionField,
  GridLayout: MaterialGridField,  
  JsonValueField,
  NumberField: MaterialNumberfield,
  ObjectField: MaterialObjectField,
  SchemaField: MaterialSchemaField,
  StringField: MaterialStringField,
  TabbedLayout: MaterialTabbedField,
  AccordionLayout: MaterialTabbedField,
  SteppedLayout: MaterialTabbedField,
  ListLayout: MaterialTabbedField,
  ColumnLayout: MaterialGridField,
  PageLayout: MaterialGridField,
  TitleField: MaterialTitleField,
  UnsupportedField: MaterialUnsupportedField,
};

export default fields;