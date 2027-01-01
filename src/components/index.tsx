'use explicit'
import React from 'react';

import lodash from 'lodash';
import * as d3 from "d3";
import * as d3array from "d3-array";
import * as d33d from "d3-3d";
import * as d3force from "d3-force";
import * as d3cloud from "d3-cloud";
import * as d3color from "d3-color";
import * as d3delaunay from "d3-delaunay";

import * as MaterialIcons from '@mui/icons-material'
import * as MaterialLab from '@mui/lab'
import * as MaterialDates from '@mui/x-date-pickers';
import * as MaterialGrid from '@mui/x-data-grid';
import * as MaterialCore from '@mui/material';

import * as DropZone from 'react-dropzone';
import * as ReactRouter from 'react-router';
import * as ReactRouterDom from 'react-router-dom';
import * as ReactBigCalendar from 'react-big-calendar';

import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import IntersectionVisible from './utility/IntersectionVisible';

import Loading from './shared/Loading';
import LinkComponent from './shared/Link';
import ReactoryRouterComponent from './reactory/ReactoryFormRouter'
import { ReactoryFormEnhanced as ReactoryFormV2 } from './reactory/ReactoryForm/ReactoryFormEnhanced';
import * as ReactoryFormUtilities from './reactory/form/utils';
import DateSelector from './dates/DateSelector';
import Calendar from './dates/Calendar';
import { CalendarLayout, MonthView, WeekView, DayView, AgendaView, YearView, MultiDayView, ScheduleView } from './shared/ReactoryCalendar';
import { LayoutThemed, SingleColumnLayout, TwoColumnGrid, BasicContainer } from './shared/Layout';
import Logo from './shared/logo';
import SlideOutLauncher from './shared/SlideOutLauncher';
import BasicModal from './shared/BasicModal';
import SpeedDialWidget from './shared/SpeedDialWidget';
import FullScreenDialog from './shared/ReactoryCoreDialog';
import { FramedWindow, ReportViewerComponent } from './shared/FramedWindow';

import TabbedNavigation from './shared/TabbedNavigation';
import ChipLabel from './shared/ChipLabel';
import TagCloud from './shared/TagCloud';
import MaterialInput from './shared/MaterialInput';
import FormSubmissionComponent from './shared/FormSubmissionComponent';
import {
  SubmissionSummary,
  SubmissionDetail,
  SubmissionQueryBuilder,
} from './shared/FormSubmissions';
import ImageComponent from './shared/ImageComponent';
import ConditionalIconComponent from './shared/ConditionalIconComponent';
import LabelComponent from '@reactory/client-core/components/reactory/ux/mui/widgets/LabelWidget';
import ReactoryDropZone from '@reactory/client-core/components/reactory/ux/mui/widgets/ReactoryDropZone';

import StyledCurrencyLabel from './shared/StyledCurrencyLabel';

import TableChildComponentWrapper from './shared/TableChildComponentWrapper';
import AccordionComponent from './shared/AccordionComponent';
import RadioGroupComponent from './shared/RadioGroupComponent';
import LookupComponent from './shared/LookupComponent';
import NotificationComponent from './shared/NotificationWidget';
import GridLayoutComponent from './shared/GridLayoutComponent';

import NotFoundComponent from './shared/NotFoundComponent';
import DocumentListComponent from './shared/DocumentListComponent';
import DocumentUploadComponent from './shared/DocumentUploadComponents';
import Cropper from './shared/image/Cropper';
import ReactorChat from './shared/ReactorChat/ReactorChat';
import { ReactorChatButton } from './shared/ReactorChat';
import ProviderConfigDialog from './shared/ReactorChat/components/ProviderConfigDialog';
import { NeuralGraphViewerComponentDefinition } from './shared/ReactorChat/components/NeuralGraphViewer';
import PersonaAvatarRenderer from './shared/ReactorChat/components/PersonaAvatarRenderer';
import { ShellWidget, WorkflowShellConsole, ChatShellTerminal, ChatShellConsole } from './shared/ReactorChat/components/Shell';


import DateLabel from './shared/DateLabel';
import { ReactoryStaticContentComponent as StaticContent, CMSContentEditor } from './shared/StaticContent';
import Label from './shared/Label';
import AlertDialog from './shared/AlertDialog';
import HelpMe from './shared/HelpMe';
import {
  BottomNavigationFooter,
  CommerceFooter,
  ContentFooter,
  Footer,
  MinimalFooter,
} from './shared/Footer';
import {
  CommerceHeader,
  ContentHeader,
  DefaultHeader,
  MinimalHeader,
  MobileBottomHeader,
  MobileDrawerHeader,
  TabsHeader,
} from './shared/header';
import { navigationBadges } from './shared/navigation';

import * as utils from './util';
import { compose } from 'redux';
import DropDownMenuComponent from './shared/menus/DropDownMenu';

import { ErrorBoundary } from '@reactory/client-core/api/ErrorBoundary';

import Forms from './reactory/forms';
import pluginComponents from './plugins';

import *  as MaterialReactoryWidgets from '@reactory/client-core/components/reactory/ux/mui/widgets';
import Markdown from 'react-markdown';
import MarkdownGfm from 'remark-gfm';
import DomPurify from 'dompurify';
import PrismCode from 'react-prism';

import WorkflowDesigner, { WorkflowCommander } from './shared/WorkflowDesigner';
import { WorkflowInstanceInspector } from './shared/WorkflowDesigner/WorkflowCommander/panels/WorkflowInstanceInspector';
import { WorkflowDataViewer, WorkflowLaunch, WorkflowTaskApproval } from './shared/WorkflowWidgets';
import JsonSchemaEditor from './shared/JsonSchemaEditor';
import FormEditor from './shared/FormEditor';
import { UserHomeFolder } from './shared/UserHomeFolder';
import { ServerFileExplorerComponentDefinition } from './shared/ServerFileExplorer';
import { UserSecretWalletComponentDefinition } from './shared/UserSecretWallet';
import { GitConfigurationComponentDefinition } from './shared/GitConfiguration';
import { WorkflowProgrammeExplorerComponentDefinition } from './shared/WorkflowProgramme';
import {
  BarChartComponentDefinition,
  LineChartComponentDefinition,
  PieChartComponentDefinition,
  ComposedChartComponentDefinition,
  FunnelChartComponentDefinition,
} from './shared/Charts';
import { D3ChartComponentDefinition } from './shared/D3Chart';
import { GraphExplorerComponentDefinition } from './shared/GraphExplorer';
import { ArtifactComponentDefinitions } from './shared/Artifact';

import * as Three from 'three';

import { UserProfile } from './shared/UserProfile';
import { useContentRender } from './shared/hooks/useContentRender';
import { ContentRenderer } from './shared/ContentRenderer';
import { Comments } from './shared/Comments/Comments';
import { MyComments } from './shared/Comments/MyComments';
import { MyCommentContextBadge } from './shared/Comments/MyCommentContextBadge';
import { MyCommentDetailPanel } from './shared/Comments/MyCommentDetailPanel';
import { MyCommentsToolbar } from './shared/Comments/MyCommentsToolbar';
import { MermaidDiagram } from './shared/MermaidDiagram';
import { CommentAnnotation } from './shared/Comments/CommentAnnotation';
import { 
  Timeline,
  TimelineItem,
  TimelineSeparator,
  TimelineConnector,
  TimelineContent,
  TimelineDot,
  TimelineOppositeContent 
} from './shared/Timeline';
import { RichEditorWidget } from '@reactory/client-core/components/reactory/ux/mui/widgets';
import { QuickFilters } from '@reactory/client-core/components/reactory/ux/mui/widgets/MaterialTableWidget/components/QuickFilters';
import { SearchBar } from '@reactory/client-core/components/reactory/ux/mui/widgets/MaterialTableWidget/components/SearchBar';
import { AdvancedFilterPanel } from '@reactory/client-core/components/reactory/ux/mui/widgets/MaterialTableWidget/components/AdvancedFilterPanel';
import UserList from './shared/UserList';

export const AdminDashboard = <NotFoundComponent waitingFor='core.AdminDashboard@1.0.0' key={'AdminDashboard - Deprecated'}/>;
export const ReactoryRouter = ReactoryRouterComponent;
export const CompanyLogo = (props) => {
  const { organization } = props;
  const logoProps = {
    backgroundSrc: utils.CDNOrganizationResource(organization.id, organization.logo),
    ...props,
  };
  return <Logo {...logoProps} />
};

export type ReactoryClientComponentRegistration = Reactory.IReactoryComponentDefinition<any> & {
  wrapWithApi?: boolean; // Whether to wrap the component with API context providers by default
};


export const componentRegistery: ReactoryClientComponentRegistration[] = [
  {
    nameSpace: 'react',
    name: 'React',
    version: '1.0.0',
    component: React,
    description: 'The React library, included for convenience to avoid multiple versions in the bundle and ensure compatibility across components.',
    tags: ['react', 'library', 'core'],
  },
  {
    nameSpace: 'reactory',
    name: 'ShellWidget',
    version: '1.0.0',
    component: ShellWidget,
    description: 'Interactive PTY shell terminal (xterm) that streams stdio over SSE. Mount in the ReactorChat side panel.',
    tags: ['shell', 'terminal', 'pty', 'reactor'],
    roles: ['ADMIN', 'DEVELOPER', 'SHELL-EXEC'],
    wrapWithApi: true,
  },
  {
    nameSpace: 'reactory',
    name: 'WorkflowShellConsole',
    version: '1.0.0',
    component: WorkflowShellConsole,
    description: 'Read-only multi-terminal console echoing live workflow cli_command steps for a channel.',
    tags: ['shell', 'terminal', 'workflow', 'reactor'],
    roles: ['ADMIN', 'DEVELOPER', 'SHELL-EXEC'],
    wrapWithApi: true,
  },
  {
    nameSpace: 'reactory',
    name: 'ChatShellTerminal',
    version: '1.0.0',
    component: ChatShellTerminal,
    description: 'Read-only terminal for a one-shot shell macro run, fed by the chat shell bus.',
    tags: ['shell', 'terminal', 'macro', 'reactor'],
    roles: ['*'],
  },
  {
    nameSpace: 'reactory',
    name: 'ChatShellConsole',
    version: '1.0.0',
    component: ChatShellConsole,
    description: 'Consolidated read-only console of one-shot shell macro runs, auto-mounted in the chat side panel.',
    tags: ['shell', 'terminal', 'macro', 'reactor'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'ErrorBoundary',
    version: '1.0.0',
    component: ErrorBoundary,
    description: 'A reusable error boundary component that catches JavaScript errors anywhere in its child component tree, logs those errors, and displays a fallback UI instead of the component tree that crashed.',
    tags: ['error handling', 'boundary', 'fallback UI', 'core'],
  },
  {
    nameSpace: 'core',
    name: 'IntersectionVisible',
    version: '1.0.0',
    component: IntersectionVisible,
    description: 'A component that uses the Intersection Observer API to track when its wrapped children become visible or hidden in the viewport, triggering callbacks accordingly.',
    tags: ['intersection observer', 'visibility', 'viewport', 'callback'],
  },
  {
    nameSpace: 'lodash',
    name: 'lodash',
    version: '1.0.0',
    component: lodash,
    description: 'A modern JavaScript utility library delivering modularity, performance & extras. Provides utility functions for common programming tasks.',
    tags: ['utility', 'library', 'functions', 'javascript'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryDropZone',
    version: '1.0.0',
    component: ReactoryDropZone,
    description: 'A file drop zone component for drag-and-drop file uploads, integrated with Reactory forms and file handling.',
    tags: ['file upload', 'drag drop', 'form widget'],
  },
  {
    nameSpace: 'core',
    name: 'ChipLabel',
    component: ChipLabel,
    version: '1.0.0',
    description: 'A component that renders Material-UI Chip components to display labels, tags, or form data, optionally with avatars and customizable styling.',
    tags: ['chip', 'label', 'tag', 'material-ui', 'form widget'],
  },
  {
    nameSpace: 'core',
    name: 'TagCloud',
    component: TagCloud,
    version: '1.0.0',
    description: 'An interactive tag cloud widget supporting multi-select/single-select filtering with customizable chips, counts, and selection callbacks.',
    tags: ['tag', 'chip', 'tag cloud', 'filter', 'selection', 'widget'],
  },
  {
    nameSpace: 'core',
    name: 'ImageComponent',
    component: ImageComponent,
    version: '1.0.0',
    description: 'An enhanced image component that supports displaying images in various modes (img, avatar, background), with file selection from UserHomeFolder, upload capabilities, and edit controls.',
    tags: ['image', 'upload', 'file selection', 'avatar', 'display'],
  },
  {
    nameSpace: 'core',
    name: 'ConditionalIconComponent',
    component: ConditionalIconComponent,
    version: '1.0.0',
    description: 'A component that conditionally renders Material-UI icons based on provided conditions or data values.',
    tags: ['icon', 'conditional', 'material-ui'],
  },
  {
    nameSpace: 'core',
    name: 'MaterialInput',
    component: MaterialInput,
    version: '1.0.0',
    description: 'A wrapper component for Material-UI input components with enhanced form integration and validation support.',
    tags: ['input', 'material-ui', 'form', 'validation'],
  },
  {
    nameSpace: 'core',
    name: 'FormSubmissionComponent',
    component: FormSubmissionComponent,
    version: '1.0.0',
    description: 'A component that handles form submission logic, including validation, API calls, and success/error handling.',
    tags: ['form', 'submission', 'validation', 'api'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryFormSubmissionSummary',
    component: SubmissionSummary,
    version: '1.0.0',
    description: 'Renders a compact one line preview of a form submission\'s data in the submissions explorer table.',
    tags: ['form', 'submission', 'explorer', 'table'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryFormSubmissionDetail',
    component: SubmissionDetail,
    version: '1.0.0',
    description: 'The expanded view of a single form submission, labelling fields with the source form\'s schema titles.',
    tags: ['form', 'submission', 'explorer', 'detail'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryFormSubmissionQueryBuilder',
    component: SubmissionQueryBuilder,
    version: '1.0.0',
    description: 'The data query field for the submissions explorer - a validated JSON predicate over the submitted form data.',
    tags: ['form', 'submission', 'explorer', 'query', 'form widget'],
  },
  {
    nameSpace: 'core',
    name: 'LabelComponent',
    component: LabelComponent,
    version: '1.0.0',
    description: 'A form widget component for displaying labels with Material-UI styling and Reactory form integration.',
    tags: ['label', 'form widget', 'material-ui'],
  },
  {
    nameSpace: 'core',
    name: 'StyledCurrencyLabel',
    component: StyledCurrencyLabel,
    version: '1.0.0',
    description: 'A component for displaying currency values with proper formatting, styling, and localization support.',
    tags: ['currency', 'formatting', 'label', 'localization'],
  },
  {
    nameSpace: 'core',
    name: 'SelectWithDataWidget',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/SelectWithData'),
    version: '1.0.0',
    description: 'A select dropdown widget that fetches and displays data from APIs, with search and filtering capabilities.',
    tags: ['select', 'dropdown', 'data', 'api', 'form widget'],
  },
  {
    nameSpace: 'core',
    name: 'TableChildComponentWrapper',
    component: TableChildComponentWrapper,
    version: '1.0.0',
    description: 'A wrapper component for rendering child components within table cells or data grid contexts.',
    tags: ['table', 'wrapper', 'data grid', 'cell'],
  },
  {
    nameSpace: 'core',
    name: 'AccordionComponent',
    component: AccordionComponent,
    version: '1.0.0',
    description: 'A collapsible accordion component for organizing content into expandable sections.',
    tags: ['accordion', 'collapsible', 'layout', 'content'],
  },
  {
    nameSpace: 'core',
    name: 'RadioGroupComponent',
    component: RadioGroupComponent,
    version: '1.0.0',
    description: 'A form component that renders a group of radio buttons for single selection from multiple options.',
    tags: ['radio', 'form', 'selection', 'group'],
  },
  {
    nameSpace: 'core',
    name: 'LookupComponent',
    component: LookupComponent,
    version: '1.0.0',
    description: 'A lookup/search component for finding and selecting items from large datasets with autocomplete functionality.',
    tags: ['lookup', 'search', 'autocomplete', 'selection'],
  },
  {
    nameSpace: 'core',
    name: 'NotificationComponent',
    component: NotificationComponent,
    version: '1.0.0',
    description: 'A component for displaying notifications, alerts, or messages to users with various severity levels.',
    tags: ['notification', 'alert', 'message', 'feedback'],
  },
  {
    nameSpace: 'core',
    name: 'GridLayoutComponent',
    component: GridLayoutComponent,
    version: '1.0.0',
    description: 'A flexible grid layout component for arranging child components in responsive grid structures.',
    tags: ['grid', 'layout', 'responsive', 'arrangement'],
  }, 
  {
    nameSpace: 'core',
    name: 'TabbedNavigation',
    component: TabbedNavigation,
    version: '1.0.0',
    description: 'A navigation component that organizes content into tabbed sections for better user experience and space utilization.',
    tags: ['navigation', 'tabs', 'ui', 'organization'],
  },
  {
    nameSpace: 'core',
    name: 'DataTable',
    component: (props) => { return (<span>core.DataTable deprecated use MuiDataTables instead.</span>) },
    version: '1.0.0',
    description: 'Deprecated data table component. Use MuiDataTables instead for modern data table functionality.',
    tags: ['table', 'data', 'deprecated', 'migration'],
  },
  {
    nameSpace: 'core',
    name: 'Link',
    component: LinkComponent,
    version: '1.0.0',
    description: 'A flexible link component that supports internal routing, external URLs, and various styling options.',
    tags: ['link', 'navigation', 'routing', 'url'],
  },
  {
    nameSpace: 'core',
    name: 'SingleColumnLayout',
    component: SingleColumnLayout,
    version: '1.0.0',
    description: 'A layout component that arranges content in a single vertical column with consistent spacing and alignment.',
    tags: ['layout', 'column', 'single', 'arrangement'],
  },
  {
    nameSpace: 'core',
    name: 'TwoColumnGrid',
    component: TwoColumnGrid,
    version: '1.0.0',
    description: 'A responsive grid layout component that organizes content into two columns with adaptive behavior.',
    tags: ['layout', 'grid', 'two-column', 'responsive'],
  },
  {
    nameSpace: 'core',
    name: 'BasicContainer',
    component: BasicContainer,
    version: '1.0.0',
    description: 'A basic container component providing consistent padding, margins, and styling for wrapped content.',
    tags: ['container', 'wrapper', 'layout', 'styling'],
  },
  {
    nameSpace: 'core',
    name: 'Logo',
    component: Logo,
    version: '1.0.0',
    description: 'A logo display component with configurable sizing and theming support.',
    tags: ['logo', 'branding', 'display', 'theme'],
  },
  {
    nameSpace: 'core',
    name: 'CompanyLogo',
    version: '1.0.0',
    component: CompanyLogo,
    description: 'A specialized logo component for displaying company branding with organization-specific configuration.',
    tags: ['logo', 'company', 'branding', 'organization'],
  },
  {
    nameSpace: 'core',
    name: 'Cropper',
    version: '1.0.0',
    component: Cropper,
    description: 'An image cropping component that allows users to select and crop portions of images with various aspect ratios.',
    tags: ['image', 'crop', 'editing', 'aspect ratio'],
  },
  {
    nameSpace: 'core',
    name: 'EmptyComponent',
    component: <p>Component Not Found</p>,
    version: '1.0.0',
    description: 'A placeholder component displayed when a requested component cannot be found or loaded.',
    tags: ['placeholder', 'error', 'fallback', 'not found'],
  },
  {
    nameSpace: 'core',
    name: 'FramedWindow',
    version: '1.0.0',
    component: FramedWindow,
    description: 'A framed window component for displaying content in modal or overlay windows with customizable headers and controls.',
    tags: ['window', 'modal', 'frame', 'overlay'],
  },
  {
    nameSpace: 'core',
    name: 'ReportViewer',
    version: '1.0.0',
    component: ReportViewerComponent,
    description: 'A component for viewing and displaying reports with formatting, export capabilities, and interactive features.',
    tags: ['report', 'viewer', 'display', 'export'],
  },
  {
    nameSpace: 'core',
    name: 'RouteNotHandled',
    component: <p>Invalid Application Path</p>,
    version: '1.0.0',
    description: 'A fallback component displayed when the application encounters an invalid or unhandled route.',
    tags: ['route', 'error', 'fallback', 'navigation'],
  },
  {
    nameSpace: 'core',
    name: 'ErrorMessage',
    component: (props) => (<p>{props.message || 'Invalid Application Path'}</p>),
    version: '1.0.0',
    description: 'A component for displaying error messages with customizable text and styling.',
    tags: ['error', 'message', 'display', 'feedback'],
  },
  {
    nameSpace: 'core',
    name: 'Loading',
    version: '1.0.0',
    component: Loading,
    description: 'A loading indicator component that displays progress spinners or skeletons during data fetching or processing.',
    tags: ['loading', 'spinner', 'progress', 'indicator'],
  },
  {
    nameSpace: 'core',
    name: 'NotFound',
    component: NotFoundComponent,
    version: '1.0.0',
    description: 'A component displayed when requested content or resources cannot be found.',
    tags: ['not found', 'error', '404', 'fallback'],
  },
  {
    nameSpace: 'core',
    name: 'DocumentListComponent',
    component: DocumentListComponent,
    version: '1.0.0',
    description: 'A component for displaying lists of documents with preview, download, and management capabilities.',
    tags: ['document', 'list', 'file', 'management'],
  },
  {
    nameSpace: 'core',
    name: 'DocumentUploadComponent',
    component: DocumentUploadComponent,
    version: '1.0.0',
    description: 'A component for uploading documents with drag-and-drop support, progress tracking, and validation.',
    tags: ['upload', 'document', 'file', 'drag-drop'],
  },
  {
    nameSpace: 'core',
    name: 'UserListWithSearch',
    component: UserList,
    version: '1.0.0',
    description: 'A user list component with search and filtering capabilities for displaying and managing user collections.',
    tags: ['user', 'list', 'search', 'filter'],
  },
  {
    nameSpace: 'core',
    name: 'UserList',
    component: UserList,
    version: '1.0.0',
    description: 'A component for displaying lists of users with basic management and interaction features.',
    tags: ['user', 'list', 'management', 'display'],
  },
  {
    nameSpace: 'core',
    name: 'HelpMe',
    version: '1.0.0',
    component: HelpMe,
    description: 'A help and support component that provides contextual assistance and guidance to users.',
    tags: ['help', 'support', 'guidance', 'assistance'],
  },
  
  {
    nameSpace: 'core',
    name: 'DateSelector',
    component: DateSelector,
    version: '1.0.0',
    description: 'A date selection component with calendar picker and date formatting capabilities.',
    tags: ['date', 'selector', 'calendar', 'picker'],
  },
  {
    nameSpace: 'core',
    name: 'Calendar',
    version: '1.0.0',
    component: Calendar,
    description: 'A calendar component for displaying dates, events, and scheduling information with interactive features.',
    tags: ['calendar', 'date', 'events', 'scheduling'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryCalendar',
    version: '1.0.0',
    component: CalendarLayout,
    description: 'A full-featured composable calendar component supporting Month, Week, Day, Agenda, Year, MultiDay, and Schedule resource views with drag and drop.',
    tags: ['calendar', 'schedule', 'agenda', 'month', 'week', 'day', 'events'],
  },
  {
    nameSpace: 'core',
    name: 'CalendarLayout',
    version: '1.0.0',
    component: CalendarLayout,
    description: 'The layout orchestrator for the ReactoryCalendar component system.',
    tags: ['calendar', 'layout', 'schedule'],
  },
  
  {
    nameSpace: 'core',
    name: 'Administration',
    component: AdminDashboard,
    version: '1.0.0',
    description: 'An administration dashboard component providing access to system management and configuration features.',
    tags: ['administration', 'dashboard', 'management', 'system'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryRouter',
    component: ReactoryRouter,
    version: '1.0.0',
    description: 'A routing component that handles navigation and page rendering within the Reactory application framework.',
    tags: ['router', 'navigation', 'routing', 'reactory'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryForm',
    component: ReactoryFormV2,
    version: '1.0.0',
    description: 'The primary form rendering component in Reactory, supporting JSON Schema and UI Schema for dynamic form generation.',
    tags: ['form', 'reactory', 'json schema', 'dynamic'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryForm',
    component: ReactoryFormV2,
    version: '2.0.0',
    description: 'Enhanced version of the Reactory form component with improved performance and additional features.',
    tags: ['form', 'reactory', 'json schema', 'dynamic', 'enhanced'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryFormUtilities',
    component: ReactoryFormUtilities,
    version: '1.0.0',
    description: 'Utility functions and helpers for working with Reactory forms, validation, and data transformation.',
    tags: ['utilities', 'form', 'reactory', 'validation'],
  },
  {
    nameSpace: 'core',
    name: 'Layout',
    version: '1.0.0',
    component: LayoutThemed,
    description: 'A themed layout component that provides consistent application structure and theming.',
    tags: ['layout', 'theme', 'structure', 'application'],
  },
  {
    nameSpace: 'core',
    name: 'BasicModal',
    version: '1.0.0',
    component: BasicModal,
    description: 'A basic modal dialog component for displaying content in overlay windows with backdrop.',
    tags: ['modal', 'dialog', 'overlay', 'backdrop'],
  },
  {
    nameSpace: 'core',
    name: 'FullScreenModal',
    version: '1.0.0',
    component: FullScreenDialog,
    description: 'A full-screen modal dialog component for immersive content display and complex interactions.',
    tags: ['modal', 'fullscreen', 'dialog', 'immersive'],
  },

  {
    nameSpace: 'core',
    name: 'RememberCredentials',
    version: '1.0.0',
    component: () => (<>Complete Migration to reactory-user plugin</>),
    description: 'A placeholder component indicating that credential management has been migrated to the reactory-user plugin.',
    tags: ['credentials', 'migration', 'placeholder', 'authentication'],
  },
  {
    nameSpace: 'core',
    name: 'SpeedDial',
    version: '1.0.0',
    component: SpeedDialWidget,
    description: 'A floating action button component that expands into multiple action options when clicked.',
    tags: ['speed dial', 'fab', 'floating action button', 'actions'],
  },
 
  {
    nameSpace: 'material-ui',
    name: 'MaterialCore',
    version: '1.0.0',
    component: MaterialCore,
    description: 'The core Material-UI library providing fundamental components and utilities for building Material Design interfaces.',
    tags: ['material-ui', 'core', 'components', 'design'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialIcons',
    version: '1.0.0',
    component: MaterialIcons,
    description: 'Material-UI icons library providing a comprehensive set of icons for use in Material Design applications.',
    tags: ['material-ui', 'icons', 'design', 'visual'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialDates',
    component: MaterialDates,
    version: '1.0.0',
    description: 'Material-UI date and time picker components for handling date selection and formatting.',
    tags: ['material-ui', 'date', 'picker', 'time'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialGrid',
    component: MaterialGrid,
    version: '1.0.0',
    description: 'Material-UI data grid component for displaying and managing tabular data with sorting, filtering, and pagination.',
    tags: ['material-ui', 'grid', 'data', 'table'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialLab',
    component: MaterialLab,
    version: '1.0.0',
    description: 'Material-UI Lab components providing experimental and advanced UI components not yet in the core library.',
    tags: ['material-ui', 'lab', 'experimental', 'advanced'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialPickers',
    version: '1.0.0',
    component: MaterialDates,
    description: 'Material-UI date and time picker components (alias for MaterialDates).',
    tags: ['material-ui', 'date', 'picker', 'time', 'alias'],
  },
  {
    nameSpace: 'material-ui',
    name: 'Material',
    version: '1.0.0',
    component: {      
      MaterialCore,
      MaterialIcons,      
      MaterialPickers: MaterialDates,
      MaterialTable: MaterialGrid,
      MaterialGrid,
      MaterialDates,
      MaterialLab
    },
    description: 'A comprehensive bundle of Material-UI components including core, icons, dates, grids, and lab components.',
    tags: ['material-ui', 'bundle', 'comprehensive', 'components'],
  },
  {
    nameSpace: 'core',
    name: 'DropDownMenu',
    version: '1.0.0',
    component: DropDownMenuComponent,
    description: 'A dropdown menu component for displaying selectable options in a compact, expandable format.',
    tags: ['dropdown', 'menu', 'selection', 'options'],
  },  
 
  {
    nameSpace: 'core',
    name: 'MaterialFormWidgets',
    version: '1.0.0',
    component: MaterialReactoryWidgets,
    description: 'A collection of Material-UI based form widgets specifically designed for Reactory forms and data handling.',
    tags: ['material-ui', 'form widgets', 'reactory', 'forms'],
  },
  SlideOutLauncher.meta,
  {
    nameSpace: 'core',
    name: 'DateLabel',
    version: '1.0.0',
    component: DateLabel,
    description: 'A component for displaying dates with proper formatting and localization support.',
    tags: ['date', 'label', 'formatting', 'localization'],
  },
  {
    nameSpace: 'core',
    name: 'StaticContent',
    version: '1.0.0',
    component: StaticContent,
    description: 'Renders managed content as markdown, HTML or plain text and lets permitted users edit it in place, with metadata, publishing, translations and AI assistance on adjacent surfaces.',
    tags: ['content', 'static', 'cms', 'rendering', 'markdown', 'translations', 'inline-editing'],
  },
  {
    nameSpace: 'core',
    name: 'CMSContentEditor',
    version: '1.0.0',
    component: CMSContentEditor,
    description: 'Standalone content editor for a slug. Hosts the same inline editing surface used by core.StaticContent.',
    tags: ['content', 'cms', 'editor', 'react', 'translations'],
  },
  {
    nameSpace: 'core',
    name: 'Label',
    version: '1.0.0',
    component: Label,
    description: 'A basic label component for displaying text with customizable styling and theming.',
    tags: ['label', 'text', 'styling', 'theme'],
  },
  {
    nameSpace: 'core',
    name: 'AlertDialog',
    version: '1.0.0',
    component: AlertDialog,
    description: 'A dialog component for displaying alerts, confirmations, and user notifications with action buttons.',
    tags: ['alert', 'dialog', 'confirmation', 'notification'],
  },  
  {
    nameSpace: 'reactory-core',
    name: 'ReactBeautifulDnD',
    version: '1.0.0',
    component: {
      DragDropContext, Droppable, Draggable
    },
    description: 'React Beautiful DnD library components for implementing drag-and-drop functionality in React applications.',
    tags: ['drag-drop', 'dnd', 'react', 'interaction'],
  },

  {
    nameSpace: 'apollo-client',
    name: 'ApolloClient',
    version: '3.2.7',
    component: {
      core: require('@apollo/client'),
      react: require('@apollo/client/react'),
      hoc: require('@apollo/client/react/hoc'),
      hooks: require('@apollo/client/react/hooks'),
      components: require('@apollo/client/react/components'),
    },
    description: 'Apollo Client library for GraphQL state management and data fetching in React applications.',
    tags: ['apollo', 'graphql', 'client', 'data fetching'],
  },
  {
    nameSpace: 'core',
    name: 'ReactoryColorPicker',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/ReactoryColorPicker').default,
    version: '1.0.0',
    description: 'A color picker widget component for selecting colors with various input methods and formats.',
    tags: ['color picker', 'widget', 'selection', 'form'],
  },
  {
    nameSpace: 'exceljs',
    name: 'ExcelJS',
    version: '3.4.0',
    component: require('exceljs'),
    description: 'ExcelJS library for reading, manipulating, and writing Excel spreadsheet files in JavaScript.',
    tags: ['excel', 'spreadsheet', 'file', 'manipulation'],
  },

  {
    nameSpace: 'hooks',
    name: 'useSizeSpec',
    component: require('./hooks/useSizeSpec').useSizeSpec,
    version: '1.0.0',
    description: 'A custom React hook for managing component sizing specifications and responsive behavior.',
    tags: ['hook', 'size', 'responsive', 'react'],
  },
  {
    nameSpace: 'reactory',
    name: 'Footer',
    component: Footer,
    version: '1.0.0',
    description: 'A footer component for displaying application footer content, links, and branding.',
    tags: ['footer', 'layout', 'branding', 'content'],
  },
  {
    nameSpace: 'reactory',
    name: 'ContentFooter',
    component: ContentFooter,
    version: '1.0.0',
    description: 'Footer for content sites: brand, link columns, social links and legal links.',
    tags: ['footer', 'layout', 'content', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'CommerceFooter',
    component: CommerceFooter,
    version: '1.0.0',
    description: 'Footer for shops: service highlights, link columns, payment methods and legal links.',
    tags: ['footer', 'layout', 'commerce', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'MinimalFooter',
    component: MinimalFooter,
    version: '1.0.0',
    description: 'One line footer with the copyright notice and legal links.',
    tags: ['footer', 'layout', 'minimal'],
  },
  {
    nameSpace: 'reactory',
    name: 'BottomNavigationFooter',
    component: BottomNavigationFooter,
    version: '1.0.0',
    description: 'Bottom tabs for small screens, used as a footer below any header.',
    tags: ['footer', 'layout', 'mobile', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'DefaultHeader',
    component: DefaultHeader,
    version: '1.0.0',
    description: 'The application header with a side drawer menu.',
    tags: ['header', 'layout', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'MinimalHeader',
    component: MinimalHeader,
    version: '1.0.0',
    description: 'A slim header that shows only the application name.',
    tags: ['header', 'layout', 'minimal'],
  },
  {
    nameSpace: 'reactory',
    name: 'MobileBottomHeader',
    component: MobileBottomHeader,
    version: '1.0.0',
    description: 'Application header for phones: a slim top bar and bottom tabs.',
    tags: ['header', 'layout', 'mobile', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'MobileDrawerHeader',
    component: MobileDrawerHeader,
    version: '1.0.0',
    description: 'Compact header for phones with a touch friendly drawer menu.',
    tags: ['header', 'layout', 'mobile', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'ContentHeader',
    component: ContentHeader,
    version: '1.0.0',
    description: 'Header for content sites: horizontal navigation with dropdowns and call to action buttons.',
    tags: ['header', 'layout', 'content', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'CommerceHeader',
    component: CommerceHeader,
    version: '1.0.0',
    description: 'Header for shops: search, account and cart above a row of categories.',
    tags: ['header', 'layout', 'commerce', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'TabsHeader',
    component: TabsHeader,
    version: '1.0.0',
    description: 'Header for portals: sections as tabs with the open section below.',
    tags: ['header', 'layout', 'tabs', 'navigation'],
  },
  {
    nameSpace: 'reactory',
    name: 'NavigationBadges',
    component: navigationBadges,
    version: '1.0.0',
    description: 'Counters shown next to menu entries, addressed by the link of the entry.',
    tags: ['navigation', 'badge', 'utility'],
  },
  {
    nameSpace: 'material-ui',
    name: 'MaterialUIColor',
    component: (<NotFoundComponent key={'material-ui.MaterialUIColor is deprecated'} />),
    version: '1.0.0',
    description: 'Deprecated Material-UI color utilities. Use the updated Material-UI theming system instead.',
    tags: ['material-ui', 'color', 'deprecated', 'theme'],
  },
  {
    nameSpace: 'core',
    name: 'ReactBigCalendar',
    component: ReactBigCalendar,
    version: '1.0.0',
    description: 'React Big Calendar component for displaying events in various calendar views with drag-and-drop support.',
    tags: ['calendar', 'events', 'react', 'drag-drop'],
  },
  {
    nameSpace: 'react-router',
    name: 'ReactRouter',
    component: ReactRouter,
    version: '1.0.0',
    description: 'React Router core library for declarative routing in React applications.',
    tags: ['router', 'react', 'routing', 'navigation'],
  },
  {
    nameSpace: 'react-router',
    name: 'ReactRouterDom',
    component: ReactRouterDom,
    version: '1.0.0',
    description: 'React Router DOM bindings for web applications, providing browser-specific routing components.',
    tags: ['router', 'dom', 'web', 'navigation'],
  },
  {
    nameSpace: 'dropzone',
    name: 'DropZone',
    version: '1.0.0',
    component: DropZone,
    description: 'React Dropzone library for handling file uploads with drag-and-drop functionality.',
    tags: ['dropzone', 'file upload', 'drag-drop', 'react'],
  },
  {
    nameSpace: 'core',
    name: 'Timeline',
    version: '1.0.0',
    component: Timeline,
    description: 'A timeline container component for displaying chronological sequences of events or activities.',
    tags: ['timeline', 'chronological', 'events', 'sequence'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineItem',
    version: '1.0.0',
    component: TimelineItem,
    description: 'An individual item within a timeline, representing a single event or milestone.',
    tags: ['timeline', 'item', 'event', 'milestone'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineSeparator',
    version: '1.0.0',
    component: TimelineSeparator,
    description: 'A separator component that visually connects timeline items with connecting lines and dots.',
    tags: ['timeline', 'separator', 'connector', 'visual'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineConnector',
    version: '1.0.0',
    component: TimelineConnector,
    description: 'A connecting line component that links timeline items vertically in the timeline layout.',
    tags: ['timeline', 'connector', 'line', 'layout'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineContent',
    version: '1.0.0',
    component: TimelineContent,
    description: 'The content area of a timeline item, containing the main information and details.',
    tags: ['timeline', 'content', 'information', 'details'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineDot',
    version: '1.0.0',
    component: TimelineDot,
    description: 'A visual indicator dot on the timeline that marks the position of each timeline item.',
    tags: ['timeline', 'dot', 'indicator', 'marker'],
  },
  {
    nameSpace: 'core',
    name: 'TimelineOppositeContent',
    version: '1.0.0',
    component: TimelineOppositeContent,
    description: 'Content positioned on the opposite side of the timeline from the main content area.',
    tags: ['timeline', 'opposite', 'content', 'positioning'],
  },
  {
    nameSpace: 'recompose',
    name: 'Recompose',
    version: '1.0.0',
    component: compose,
    description: 'Recompose library providing higher-order components and utilities for React component composition.',
    tags: ['recompose', 'hoc', 'composition', 'react'],
  },
  {
    nameSpace: 'd3',
    name: 'Package',
    version: '1.0.0',
    component: {
      d3,
      d3array,
      d33d,
      d3cloud,
      d3color,
      d3delaunay,
      d3force
    },
    description: 'D3.js data visualization library and its modules for creating interactive data-driven documents.',
    tags: ['d3', 'visualization', 'data', 'charts'],
  },
  {
    nameSpace: 'reactor',
    name: 'ReactorChat',
    version: '1.0.0',
    component: ReactorChat,
    description: 'A chat interface component for the Reactor AI assistant with conversation management and messaging.',
    tags: ['chat', 'reactor', 'ai', 'conversation'],
  },
  // The provider credentials dialog, shared by the chat (mode "user") and the admin
  // AI provider screen (mode "app", for the app-wide key).
  {
    nameSpace: 'reactor',
    name: 'ProviderConfigDialog',
    version: '1.0.0',
    component: ProviderConfigDialog,
    description: 'Dialog for AI provider credentials: a chat-only key, the user\'s own key (AI_ALLOW_PROVIDER_USER_KEY) or the app-wide key (ADMIN).',
    tags: ['reactor', 'ai', 'provider', 'credentials'],
  },
  // reactor.NeuralBackground@1.0.0 — the interactive graph viewer for the chat
  // side panel. Runs the shared GraphExplorer engine in 3D so it has the same
  // capabilities as the 2D explorer; the ambient background behind the chat is
  // NeuralBrainBackground, imported directly by ReactorChat.
  NeuralGraphViewerComponentDefinition,
  {
    nameSpace: 'reactor',
    name: 'PersonaAvatar',
    version: '1.0.0',
    component: PersonaAvatarRenderer,
    description: 'Three.js WebGL realtime 3D avatar renderer for an AI persona, driven by appearance descriptors and optional mesh/material artefacts.',
    tags: ['webgl', 'threejs', 'avatar', 'persona', 'ai'],
  },
  {
    nameSpace: 'reactor',
    name: 'ReactorChatButton',
    version: '1.0.0',
    component: ReactorChatButton,
    description: 'A floating action button that launches the Reactor chat interface for AI assistance.',
    tags: ['chat', 'button', 'reactor', 'ai', 'fab'],
  },
  ...Forms,
  {
    nameSpace: 'core',
    name: 'Markdown',
    version: '1.0.0',
    component: Markdown,
    description: 'React Markdown component for rendering Markdown content as formatted HTML.',
    tags: ['markdown', 'rendering', 'content', 'formatting'],
  },
  {
    nameSpace: 'core',
    name: 'MarkdownGfm',
    version: '1.0.0',
    component: MarkdownGfm,
    description: 'Remark GFM plugin for GitHub Flavored Markdown support in React Markdown components.',
    tags: ['markdown', 'gfm', 'github', 'plugin'],
  },
  {
    nameSpace: 'core',
    name: 'DOMPurify',
    version: '1.0.0',
    component: DomPurify,
    description: 'DOMPurify library for sanitizing HTML and preventing XSS attacks in user-generated content.',
    tags: ['security', 'xss', 'sanitization', 'html'],
  },
  {
    nameSpace: 'core',
    name: 'PrismCode',
    version: '1.0.0',
    component: PrismCode,
    description: 'Prism.js syntax highlighting component for displaying code with proper formatting and colors.',
    tags: ['syntax highlighting', 'code', 'prism', 'formatting'],
  },
  {
    nameSpace: 'three',
    name: 'Three',
    version: '1.0.0',
    component: Three,
    description: 'Three.js 3D graphics library for creating and displaying animated 3D computer graphics in web browsers.',
    tags: ['3d', 'graphics', 'animation', 'webgl'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowCommander',
    version: '1.0.0',
    component: WorkflowCommander,
    description: 'Floating draggable workflow command center widget with active instance control, user task queue, and schedule manager.',
    tags: ['workflow', 'commander', 'widget', 'tasks', 'schedules', 'fab'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowInstanceInspector',
    version: '1.0.0',
    component: WorkflowInstanceInspector,
    description: 'Detailed inspection viewer for workflow instances, step execution timelines, data, and live logs.',
    tags: ['workflow', 'inspector', 'instance', 'execution', 'history', 'logs'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowDataViewer',
    version: '1.0.0',
    component: WorkflowDataViewer,
    description: 'Interactive JSON and YAML data viewer with toggle and download support.',
    tags: ['workflow', 'data', 'viewer', 'json', 'yaml'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowLaunch',
    version: '1.0.0',
    component: WorkflowLaunch,
    description: 'Workflow launch trigger widget with JSON parameter inputs.',
    tags: ['workflow', 'launch', 'execute', 'start'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowTaskApproval',
    version: '1.0.0',
    component: WorkflowTaskApproval,
    description: 'Workflow user task approval card with structured metadata and reject/approve actions.',
    tags: ['workflow', 'task', 'approval', 'user-task'],
    roles: ['*'],
  },
  {
    nameSpace: 'core',
    name: 'WorkflowDesigner',
    version: '1.0.0',
    component: WorkflowDesigner,
    description: 'A visual workflow designer component for creating and editing business process workflows.',
    tags: ['workflow', 'designer', 'business process', 'visual'],
  },
  {
    nameSpace: 'shared',
    name: 'JsonSchemaEditor',
    version: '1.0.0',
    component: JsonSchemaEditor,
    description: 'A JSON Schema editor component for creating and modifying JSON schemas with validation.',
    tags: ['json schema', 'editor', 'validation', 'schema'],
  },
  {
    nameSpace: 'core',
    name: 'UserProfile',
    version: '1.0.1',
    component: UserProfile,
    description: 'A user profile component for displaying and editing user information and settings.',
    tags: ['user', 'profile', 'settings', 'information'],
  },
  {
    nameSpace: 'core',
    name: 'UserHomeFolder',
    version: '1.0.0',
    component: UserHomeFolder,
    description: 'A file management component providing access to the user\'s home folder and file operations.',
    tags: ['file management', 'user', 'folder', 'files'],
  },
  // core.ServerFileExplorer@1.0.0 - server-side folder picker. Registered so
  // server modules compiled into client plugins can resolve it through
  // reactory.getComponents() instead of re-implementing the browser.
  ServerFileExplorerComponentDefinition,
  // core.UserSecretWallet@1.0.0 - the signed-in user's secret wallet (list /
  // add / rotate / revoke, metadata only). Registered so an app route, the chat
  // side panel and the git configuration screen (WP-08) can mount it by FQN.
  UserSecretWalletComponentDefinition,
  // core.GitConfiguration@1.0.0 - the git remotes of the open workspace with the
  // wallet credential bound to each host (WP-08). Registered so the chat, an app
  // route or another shared component can mount it by FQN.
  GitConfigurationComponentDefinition,
  // core.WorkflowProgrammeExplorer@1.0.0 - the visual explorer for a workflow
  // programme: packages as a dependency sequence, expanding a package to its
  // child workflow instance, and the read-only designer pane for an instance.
  // Registered so an app route, the WorkflowCommander or another shared
  // component can mount it by FQN with `{ programmeId }`.
  WorkflowProgrammeExplorerComponentDefinition,
  {
    nameSpace: 'reactory',
    name: 'FormEditorEnhanced',
    version: '1.0.0',
    component: FormEditor,
    description: 'An enhanced form editor component for creating and modifying Reactory forms with advanced features.',
    tags: ['form editor', 'reactory', 'enhanced', 'forms'],
  },
  {
    nameSpace: 'core',
    name: 'UserAvatar',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/UserAvatar').default,
    description: 'A user avatar component that displays user profile pictures with fallback to initials.',
    tags: ['avatar', 'user', 'profile picture', 'initials'],
  },
  {
    nameSpace: 'core',
    name: 'StatusBadge',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/StatusBadge').default,
    description: 'A status indicator badge component for displaying various status states with colors and icons.',
    tags: ['status', 'badge', 'indicator', 'state'],
  },
  {
    nameSpace: 'core',
    name: 'RelativeTime',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/RelativeTime').default,
    description: 'A component for displaying relative time (e.g., "2 hours ago") with automatic updates.',
    tags: ['time', 'relative', 'display', 'updates'],
  },
  {
    nameSpace: 'core',
    name: 'ChipArray',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/ChipArray').default,
    description: 'A chip array component for displaying and managing lists of tags or arguments as chips.',
    tags: ['chips', 'tags', 'array', 'widget'],
  },
  {
    nameSpace: 'core',
    name: 'useContentRender',
    version: '1.0.0',
    component: useContentRender,
    description: 'A custom React hook for rendering dynamic content with support for various content types.',
    tags: ['hook', 'content', 'rendering', 'dynamic'],
  },
  {
    nameSpace: 'core',
    name: 'ContentRenderer',
    version: '1.0.0',
    component: ContentRenderer,
    description: 'Renders Markdown, HTML, plain text, Mermaid diagrams, LaTeX math expressions, and Reactory components with integrated commenting support.',
    tags: ['content', 'renderer', 'markdown', 'html', 'comments', 'discussions'],
  },
  {
    nameSpace: 'core',
    name: 'Comments',
    version: '1.0.0',
    component: Comments,
    description: 'Threaded commenting component with reactions, editing, soft deletion, and real-time AMQ updates.',
    tags: ['comments', 'threads', 'discussion', 'social', 'collaboration'],
  },
  {
    nameSpace: 'core',
    name: 'MyComments',
    version: '1.0.0',
    component: MyComments,
    description: 'A user-scoped lookup surface listing every comment the signed-in user has authored, with back-links to the originating content, chat session or support ticket.',
    tags: ['comments', 'activity', 'my-comments', 'lookup', 'review'],
  },
  {
    nameSpace: 'core',
    name: 'MyCommentContextBadge',
    version: '1.0.0',
    component: MyCommentContextBadge,
    description: 'Color-coded chip rendering a comment context (content, knowledge base, chat, support ticket) as a friendly label.',
    tags: ['comments', 'my-comments', 'badge', 'context'],
  },
  {
    nameSpace: 'core',
    name: 'MyCommentDetailPanel',
    version: '1.0.0',
    component: MyCommentDetailPanel,
    description: 'Expanding detail panel for a My Comments grid row, showing the full comment body and a link back to the originating resource.',
    tags: ['comments', 'my-comments', 'detail', 'panel'],
  },
  {
    nameSpace: 'core',
    name: 'MyCommentsToolbar',
    version: '1.0.0',
    component: MyCommentsToolbar,
    description: 'Toolbar for the My Comments grid with debounced search, context filter facets and refresh.',
    tags: ['comments', 'my-comments', 'toolbar', 'filter', 'search'],
  },
  {
    nameSpace: 'core',
    name: 'CommentAnnotation',
    version: '1.0.0',
    component: CommentAnnotation,
    description: 'Interactive in-body text highlight annotation with tooltips and thread activations.',
    tags: ['comment', 'annotation', 'highlight', 'discussion', 'inline'],
  },
  {
    nameSpace: 'core',
    name: 'RichEditorWidget',
    version: '1.0.0',
    component: RichEditorWidget,
    description: 'A rich text editor widget component for creating and editing formatted text content.',
    tags: ['rich text', 'editor', 'widget', 'formatting'],
  },
  {
    nameSpace: 'core',
    name: 'QuickFilters',
    version: '1.0.0',
    component: QuickFilters,
    description: 'A quick filter component for applying common filters to data tables and lists.',
    tags: ['filters', 'quick', 'data', 'table'],
  },
  {
    nameSpace: 'core',
    name: 'SearchBar',
    version: '1.0.0',
    component: SearchBar,
    description: 'A search bar component for performing text-based searches across data and content.',
    tags: ['search', 'bar', 'text', 'query'],
  },
  {
    nameSpace: 'core',
    name: 'AdvancedFilterPanel',
    version: '1.0.0',
    component: AdvancedFilterPanel,
    description: 'An advanced filtering panel component for complex data filtering with multiple criteria.',
    tags: ['filter', 'advanced', 'panel', 'criteria'],
  },
  // Shared chart components
  BarChartComponentDefinition,
  LineChartComponentDefinition,
  PieChartComponentDefinition,
  ComposedChartComponentDefinition,
  FunnelChartComponentDefinition,
  // D3 chart component
  D3ChartComponentDefinition,
  // Reactor system graph explorer (three.js)
  GraphExplorerComponentDefinition,
  ...ArtifactComponentDefinitions,
  {
    nameSpace: 'core',
    name: 'MermaidDiagram',
    version: '1.0.0',
    component: MermaidDiagram,
    description: 'Interactive Mermaid diagram renderer with syntax error detection, graceful fallback, and source code editor toggle.',
    tags: ['mermaid', 'diagram', 'chart', 'flowchart', 'sequence', 'visual', 'graph'],
  },
  {
    nameSpace: 'core',
    name: 'Mermaid',
    version: '1.0.0',
    component: MermaidDiagram,
    description: 'Interactive Mermaid diagram renderer with syntax error detection, graceful fallback, and source code editor toggle.',
    tags: ['mermaid', 'diagram', 'chart', 'flowchart', 'sequence', 'visual', 'graph'],
  },
  {
    nameSpace: 'google',
    name: 'GoogleAuthUrlWidget',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/GoogleAuthWidget').default,
    description:
      'Renders a button that mints and opens the Google Workspace OAuth consent URL. Safe to embed in any form via ui:widget or ui:field, or mount standalone as a component.',
    tags: ['google', 'oauth', 'auth', 'connect', 'widget', 'gmail', 'calendar', 'drive'],
  },
  {
    nameSpace: 'google',
    name: 'GoogleConnectionPanel',
    version: '1.0.0',
    component: require('@reactory/client-core/components/reactory/ux/mui/widgets/GoogleAuthWidget/GoogleConnectionPanel').default,
    description:
      "Manages the signed-in user's Google Workspace connection: shows its status, picks the services to grant, connects or reconnects through Google's consent screen, and disconnects.",
    tags: ['google', 'oauth', 'connect', 'disconnect', 'account', 'gmail', 'calendar', 'drive'],
  },
  // Append plugin components
  ...pluginComponents
];

