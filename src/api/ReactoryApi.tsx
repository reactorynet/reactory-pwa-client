import React from "react";
import i18next, { i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';
import { registerMomentLocale, setLocaleProvider } from './formatters';
// No `i18next-browser-languagedetector` here on purpose. Detection is owned by
// `./language` (`resolvePreferredLanguage`), which can honour an in-app choice;
// the detector reads only browser preferences, so registering it added a second,
// divergent path. The server removed its detector for the same reason — one
// detection path per side.
import ReactDOM from 'react-dom';
import { renderIntoNode, unmountNode } from './domRoots';
import PropTypes from "prop-types";
import EventEmitter from 'eventemitter3';
import inspector from 'schema-inspector';
import { v4 as uuid } from 'uuid';
import classNames from 'classnames';
import { NavigateFunction, BrowserRouter as Router, } from 'react-router-dom';
import { Provider } from 'react-redux';
import { ApolloClient, gql, ApolloProvider, NormalizedCacheObject, Resolvers, MutationOptions, ApolloQueryResult, QueryResult, RefetchQueriesOptions, MutationResult, FetchResult, ApolloError, ServerError } from '@apollo/client';
import localForage from 'localforage';
import { CssBaseline } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import * as lodash from 'lodash';
import { intersection, isArray, isEmpty, isNil, template } from 'lodash';
import type { LoDashWrapper, LoDashStatic, TemplateExecutor, TemplateOptions } from 'lodash';
import moment from 'moment';
// import objectMapper from './objectMapper';
import objectMapper from 'object-mapper';
import { parseObjectMapperFunction } from './objectMapper/parseObjectMapper';
import {
  attachComponent,
  getAvatar,
  getOrganizationLogo,
  getUserFullName,
  ThemeResource,
  injectResources,
  omitDeep,
  makeSlug,
  deepEquals,
  CDNResource,
  isEmail,
  isValidPassword,
  nil,
  nilStr,
} from '@reactory/client-core/components/util';

import { safeCDNUrl } from '../utils/safeUrl';

import amq from '@reactory/client-core/amq';
import { ReactoryApiEventNames, InitProgressEvent } from './ApiEventNames';
import * as RestApi from './RestApi';
import GraphQL from '@reactory/client-core/api/graphql';
import { Theme, Typography } from "@mui/material";
import icons from '@reactory/client-core/assets/icons';
import * as queryString from '@reactory/client-core/components/utility/query-string';
import humanNumber from 'human-number';
import humanDate from 'human-date';
import { withReactory, ReactoryProvider } from './ApiProvider';
import { isSessionExpiredApiStatus } from '../app/authStatus';

/**
 * One withReactory wrapper per registered component. Wrapping on every
 * getComponent call handed React a new component type each time, so any
 * caller that looked a component up during render (route resolution, form
 * registries, panels, table cells) remounted that subtree whenever it
 * re-rendered, losing its state; e.g. the admin profile dialog closed when its
 * Memberships tab registered a helper component. A re-registered component is
 * a new object, so it still gets a new wrapper.
 */
const withReactoryWrappers = new WeakMap<object, unknown>();
const withReactoryOnce = <T,>(component: T): T => {
  if (!component || (typeof component !== 'function' && typeof component !== 'object')) {
    return compose(withReactory)(component) as T;
  }
  const key = component as unknown as object;
  let wrapped = withReactoryWrappers.get(key) as T | undefined;
  if (!wrapped) {
    wrapped = compose(withReactory)(component) as T;
    withReactoryWrappers.set(key, wrapped);
  }
  return wrapped;
};
import {
  ReactoryLoggedInUser,
  anonUser,
  storageKeys,
  readAuthToken,
  writeAuthToken,
  clearAuthToken,
  writeLoggedInUser,
} from './local';
import ReactoryApolloClient from './ReactoryApolloClient';
import Reactory from '@reactorynet/reactory-core';
import { compose } from "redux";
import { ApiStatus as ApiStatusQueryFactory } from './graphql/graph/queries';
import { ApiStatusQueryScope } from "./graphql/graph/queries/ApiStatus";
import { ReactoryResourceLoader } from "./ReactoryResourceLoader";
import { ReactoryPluginLoader } from './ReactoryPluginLoader';
import { resolveComponentKey } from './componentResolution';
import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  SUPPORTED_LANGUAGE_CODES,
  buildSupportedLanguages,
  getStoredLanguage,
  isSupportedLanguage,
  languageCandidates,
  normaliseLanguage,
  resolveAccountLanguage,
  resolvePreferredLanguage,
  setStoredLanguage,
} from './language';

// The anonymous account the PWA signs in as before a user logs in. Only
// REACT_APP_* variables reach the bundle, so these are public by design; the
// server-side account must hold the ANON role only. The fallbacks match the
// accounts seeded by existing development databases.
const REACTORY_APPLICATION_ANONUSER_EMAIL = process.env.REACT_APP_ANONUSER_EMAIL || 'anonymous@reactory.local';
const REACTORY_APPLICATION_ANONUSER_PASSWORD = process.env.REACT_APP_ANONUSER_PASSWORD || 'anonymous-password';

const pluginDefinitionValid = (definition) => {
  const pass = {
    nameSpace: false,
    name: false,
    component: false,
    version: false
  };

  if (isNil(definition) === true) return false;

  Object.keys(definition).forEach((property) => {
    pass[property] = isNil(definition[property]) === false;
  });

  return pass.nameSpace && pass.name && pass.component && pass.version;
};


export { ReactoryApiEventNames } from './ApiEventNames';

export const EmptyComponent = (fqn) => {
  return (<Typography>No Component For Fqn: {fqn}</Typography>)
};

const componentFqn = ({ nameSpace, name, version }) => {
  return `${nameSpace}.${name}@${version}`;
};

export const reactoryDomNode = () => {
  const domNode = document.createElement("div");
  domNode.setAttribute('reactory', 'generated')
  domNode.id = `reactory_modal_widget_${uuid().replace("-", "_")}`;
  return domNode;
}
/**
 * This function allows you to pass in a templated object definition.
 * The function iterates over every propery of the object and then
 * checks the value of that property.
 *
 * If the property is a string, we check for a template pattern ${...}
 * and then parse the template against the input propety bag data.
 * @param templateObject
 * @param props
 */
export function parseTemplateObject(templateObject: Object, props: any): any {

  if (templateObject === null || templateObject === undefined) return null;

  let _$ret: any = {};

  Object.keys(templateObject).forEach((ep) => {
    let toep = typeof templateObject[ep];
    switch (toep) {
      case "string": {
        if (templateObject[ep].indexOf("${") >= 0) {
          _$ret[ep] = template(templateObject[ep])(props);
        } else {
          _$ret[ep] = templateObject[ep];
        }
        break;
      }
      case "object": {
        _$ret[ep] = parseTemplateObject(templateObject[ep], props);
        break;
      }
      default: {
        _$ret[ep] = templateObject[ep];
      }
    }
  });

  return _$ret;
}

const transformFunctionBuiltInId = (value, sourceObject, destinationObject, destinationKey, transform: string, reactory: Reactory.Client.IReactoryApi) => {
  switch (transform) {
    case 'toInt':
      return parseInt(value);
    case 'toString':
      return String(value);
    case 'toDate':
      return new Date(value);
    case 'toBoolean':
      return Boolean(value);
    case 'toFloat':
      return parseFloat(value);
    case 'toNumber':
      return Number(value);
    case 'toObject':
      return JSON.parse(value);
    default: 
      {
        //check if the transform is a function reference on the reactory 
        const transformFunction = reactory.$func[transform] ? reactory.$func[transform] : reactory.getComponent<Function>(transform);
        if (transformFunction) {
          return transformFunction(value, sourceObject, destinationObject, destinationKey);
        } else {
          return value;
        }
      }

  }
}

// Use the new parseObjectMapperFunction from the objectMapper directory
const parseObjectMapper = parseObjectMapperFunction;



export const componentPartsFromFqn = (fqn: string) => {
  if (typeof fqn === 'string' && fqn.length > 0) {
    if (fqn.indexOf('.') >= 1) {
      let _fqn = fqn;
      const atpos = fqn.indexOf('@');
      const componentMeta = {
        nameSpace: '',
        name: '',
        version: '',
      };

      if (atpos >= 3) {
        //shortest possible compnonent name a.b@1
        const versionParts = fqn.split('@')
        componentMeta.version = versionParts[1];
        _fqn = versionParts[0];
      }

      const nameParts = _fqn.split('.')

      if (nameParts.length === 2) {
        componentMeta.nameSpace = nameParts[0];
        componentMeta.name = nameParts[1];
      }

      if (nameParts.length === 1) {
        componentMeta.nameSpace = '__runtime__';
        componentMeta.name = nameParts[0];
      }

      if (nameParts.length > 2) {
        componentMeta.name = nameParts[nameParts.length];
        for (let p: number = 0; p < nameParts.length - 1; p += 1) {
          if (p === nameParts.length - 1) {
            componentMeta.nameSpace += nameParts[p]
          } else {
            componentMeta.nameSpace += `${nameParts[p]}.`
          }
        }
      }


      return componentMeta;

    }
  }
  throw new Error('Component FQN not valid, must have at least nameSpace.name with version being options i.e. nameSpace.name@version')
}


export interface WindowSizeSpec {
  innerHeight: number,
  innerWidth: number,
  outerHeight: number,
  outerWidth: number,
  view: string,
  resolution: {
    height: number,
    width: number,
  },
  ratio: number,
  size: string
}

interface ReactoryTheme extends Theme {
  [key: string]: any
}



const FORM_QUERY_SEGMENTS = {
  FORM_CORE_ELEMENTS: `
    id
    uiFramework
    uiSupport
    registerAsComponent
    title
    tags
    display
    icon
    avatar
    name
    nameSpace
    description
    version
    className
    style
    helpTopics
    defaultUiSchemaKey
    defaultFormValue
    roles
    options
    submission {
      enabled
      allowAnonymous
      allowUpdate
      canExplore
      readRoles
      submitRoles
    }
  `,
  FORM_SCHEMAS: `
    schema
    uiSchema
    sanitizeSchema
    modules {
      id
      src
      url
      signed
      signature
      compiler
      compilerOptions
      roles
    }
    uiResources {
      id
      name
      type
      required
      expr
      uri
      integrity
    }
    uiSchemas {
      id
      title
      key
      description
      icon
      graphql {
        query
        mutation
        queries
        clientResolvers
      }
      uiSchema
      modes
    }
    graphql {
      query
      mutation
      queries
      clientResolvers
    }
  `,
  ADDITIONAL: `
    components  
    defaultPdfReport
    defaultExport
    exports
    reports    
    refresh
    widgetMap {
      componentFqn
      component
      widget
    }
    backButton
    workflow
    noHtml5Validate
    formContext
    eventBubbles {
      eventName
      action
      functionFqn
    }
    componentDefs
    queryStringMap
    dependencies {
      fqn
      props
      propsMap
      componentType
    }
  `
}

class ReactoryApi extends EventEmitter implements Reactory.Client.IReactoryApi {
  [key: string]: unknown;
  $windowSize: Reactory.Client.IWindowSizeSpec = null;
  $user: any;
  history: any;
  params: any;
  queries: any;
  mutations: any;
  props: Object;
  componentRegister: Reactory.Client.IReactoryComponentRegister;
  //@ts-ignore
  client: ApolloClient<NormalizedCacheObject>;
  login: (username: string, password: string) => Promise<Reactory.Client.ILoginResult>;
  log: (message: string, params?: unknown) => void;
  debug: (message: string, params?: unknown) => void;
  warning: (message: string, params?: unknown) => void;
  error: (message: string, params?: unknown) => void;
  info: (message: string, params?: unknown) => void;
  register: (username: string, password: string) => void;
  reset: (email: string, password: string) => void;
  forgot: (email: string) => void;
  utils: Reactory.Client.IReactoryApiUtils;
  companyWithId: (id: string) => Promise<Reactory.Models.IOrganization>;
  $func: { [key: string]: (kwargs: unknown[]) => unknown; };
  rest: Object = null;
  tokenValidated: boolean = false;
  lastValidation: number;
  tokenValid: boolean = false;
  /**
   * Theme resolved from the active organization (ORG-014). When set it takes
   * precedence over `user.activeTheme` inside `getTheme()`; the organization
   * theme service clears it whenever the organization has no usable theme, so
   * the client theme (and then App's appTheme fallback) applies again.
   *
   * This is intentionally not a second theme cache: it is a value that
   * `getTheme()` publishes, and `App.applyTheme` only ever reads `getTheme()`.
   */
  $themeOverride: Reactory.UX.IReactoryTheme | null = null;
  getAvatar: (profile: Reactory.Models.IUser, alt?: string) => string;
  getOrganizationLogo: (organizationId: string, file: string) => string;
  getUserFullName: (user: Reactory.Models.IUser) => string;
  getThemeResource: (path?: string) => string;
  getCDNResource: (path: string) => string;
  CDN_ROOT: string;
  API_ROOT: string = process.env.REACT_APP_API_ENDPOINT || 'http://localhost:4000';
  CLIENT_KEY: string = process.env.REACT_APP_CLIENT_KEY;
  CLIENT_PUBLIC_KEY: string = process.env.REACT_APP_CLIENT_PUBLIC_KEY;
  /**
   * @deprecated The browser no longer holds the tenant secret. This alias
   * carries the public key for templates that still interpolate CLIENT_PWD;
   * send it as `x-client-public-key`, never as `x-client-pwd`.
   */
  CLIENT_PWD: string = process.env.REACT_APP_CLIENT_PUBLIC_KEY;
  formSchemas: Reactory.Forms.IReactoryForm[]
  /**
   * This is a map of form schemas that have been loaded from the server
   */
  formSchemaMap: {
    [key: string]: { 
      form: Reactory.Forms.IReactoryForm,
      lastFetch: Date,
      hash: number,
      index: number,
    }
  }
  formValidationMaps: any;
  formTranslationMaps: any;
  formSchemaLastFetch: Date = null;
  assets: {
    logo: string;
    avatar: string;
    icons: {
      16: string;
      32: string;
      44: string;
      64: string;
      144: string;
      192: string;
      512: string;
    };
  } = null;
  amq: any = null;
  statistics: any = null;
  __form_instances: any = null;
  flushIntervalTimer: any = null;
  __REACTORYAPI: boolean = true;
  publishingStats: boolean;
  reduxStore: any;
  muiTheme: any;
  queryObject: any;
  queryString: any;
  objectToQueryString: (obj: unknown) => string;
  clearCache: () => void;
  ws_link: any;
  $development_mode: boolean = false;
  __uuid: string;
  React: typeof React;
  i18n: i18n = i18next;
  /** Languages the application ships translations for. */
  supportedLanguages: Array<{ code: string; label: string }> = SUPPORTED_LANGUAGES.map((language) => ({ code: language.code, label: language.label }));
  /** Locales whose translation bundles are present in the i18n instance. */
  private loadedLanguages: Set<string> = new Set<string>();
  /** Guards against out-of-order completions when switching language rapidly. */
  private languageChangeToken: number = 0;
  navigation: NavigateFunction;
  location: any;
  constructor(props) {
    super();

    this.history = null;
    this.props = props;
    this.componentRegister = {
      "core.ReactoryResourceLoader@1.0.0": {
        component: ReactoryResourceLoader,
        nameSpace: 'core',
        name: 'ReactoryResourceLoader',
        version: '1.0.0',
        description: 'Default Reactory Resource Loader',
        componentType: 'function',
        roles: ['ADMIN', 'USER', 'ANON'],
        tags: ['core', 'resource', 'loader'],
        title: 'Reactory Resource Loader',
      },
      "core.ReactoryPluginLoader@1.0.0": {
        component: ReactoryPluginLoader,
        nameSpace: 'core',
        name: 'ReactoryPluginLoader',
        version: '1.0.0',
        description: 'Default Reactory Plugin Loader',
        componentType: 'function',
        roles: ['ADMIN', 'USER', 'ANON'],
        tags: ['core', 'plugin', 'loader'],
        title: 'Reactory Plugin Loader',
      }
    };
    this.queries = GraphQL.queries;
    this.mutations = GraphQL.mutations;
    this.login = RestApi.login.bind(this);
    this.companyWithId = RestApi.companyWithId;
    this.register = RestApi.register;
    this.reset = RestApi.reset;
    this.forgot = RestApi.forgot;
    this.checkUsername = RestApi.checkUsername;
    this.forms = this.forms.bind(this);
    this.form = this.form.bind(this);
    this.React = React;

    this.utils = {
      omitDeep,
      queryString,
      hashCode: (inputString: string) => {
        if (!inputString || typeof inputString !== 'string') return 0;
        let h = 0;
        for (let i = 0; i < inputString.length; i += 1) {
          h = (Math.imul(31, h) + inputString.charCodeAt(i)) | 0;
        }
        return h;
      },
      injectResources,
      componentFqn,
      componentPartsFromFqn,
      //componentDefinitionFromFqn,
      pluginDefinitionValid,
      nil,
      nilStr,
      lodash,
      moment,
      objectMapper,
      template,
      humanNumber,
      inspector,
      gql,
      humanDate,
      slugify: makeSlug,
      deepEquals,
      templateObject: parseTemplateObject,
      parseObjectMap: (objectMap: Reactory.ObjectMap) => {
        return parseObjectMapper(objectMap, this);
      },
      classNames,
      uuid,
      collectData: (forms: any[], shape: any) => {
        let data = forms.map((reactoryForm) => {
          if (reactoryForm.formRef && reactoryForm.formRef.current) {
            return reactoryForm.formRef.current.state.formData
          }
        });

        if (shape) return objectMapper(data, shape);
        return data;
      },
      localForage,
      isEmail,
      isValidPassword
    };
    this.$func = {
      'core.NullFunction': (params) => {
        this.log('An extension function was not found', [params]);;
        return 0;
      }
    };
    this.registerFunction = this.registerFunction.bind(this);
    this.rest = {
      json: {
        get: RestApi.getRemoteJson,
        post: RestApi.postRemoteJson,
      },
      text: {
        get: RestApi.getContent
      }
    };
    this.tokenValidated = false;
    this.tokenValid = null;
    this.lastValidation = null;
    this.validateToken = this.validateToken.bind(this);
    this.resetPassword = this.resetPassword.bind(this);
    this.logout = this.logout.bind(this);
    this.setUser = this.setUser.bind(this);
    this.afterLogin = this.afterLogin.bind(this);
    this.registerComponent = this.registerComponent.bind(this);
    this.getComponent = this.getComponent.bind(this);
    this.findComponentEntry = this.findComponentEntry.bind(this);
    this.mountComponent = this.mountComponent.bind(this);
    this.showModalWithComponent = this.showModalWithComponent.bind(this);
    this.getComponents = this.getComponents.bind(this);
    this.getGlobalComponents = this.getGlobalComponents.bind(this);
    this.status = this.status.bind(this);
    this.getAvatar = getAvatar;
    this.getOrganizationLogo = getOrganizationLogo;
    this.getUserFullName = getUserFullName;
    this.getTheme = this.getTheme.bind(this);
    this.getRoutes = this.getRoutes.bind(this);
    this.getNotFoundComponent = this.getNotFoundComponent.bind(this);
    this.isAnon = this.isAnon.bind(this);
    this.raiseFormCommand = this.raiseFormCommand.bind(this);
    this.onFormCommandEvent = this.onFormCommandEvent.bind(this);
    this.startWorkFlow = this.startWorkFlow.bind(this);
    this.CDN_ROOT = process.env.REACT_APP_CDN || 'http://localhost:4000/cdn';
    this.API_ROOT = process.env.REACT_APP_API_ENDPOINT || 'http://localhost:4000';
    this.CLIENT_KEY = process.env.REACT_APP_CLIENT_KEY;
    this.CLIENT_PUBLIC_KEY = process.env.REACT_APP_CLIENT_PUBLIC_KEY;
    this.CLIENT_PWD = process.env.REACT_APP_CLIENT_PUBLIC_KEY;
    this.formSchemas = [];
    this.formSchemaMap = {};
    this.formValidationMaps = {};
    this.formTranslationMaps = {};
    this.formSchemaLastFetch = null;
    this.amq = amq;
    this.loadComponentWithFQN = this.loadComponentWithFQN.bind(this);
    this.loadComponent = this.loadComponent.bind(this);
    this.renderForm = this.renderForm.bind(this);
    this.graphqlMutation = this.graphqlMutation.bind(this);
    this.graphqlQuery = this.graphqlQuery.bind(this);
    this.getLastUserEmail = this.getLastUserEmail.bind(this);
    this.setLastUserEmail = this.setLastUserEmail.bind(this);
    this.saveUserLoginCredentials = this.saveUserLoginCredentials.bind(this);
    this.getUserLoginCredentials = this.getUserLoginCredentials.bind(this);
    this.setAuthToken = this.setAuthToken.bind(this);
    this.getAuthToken = this.getAuthToken.bind(this);
    // ensure the CDN_ROOT does not end with a slash
    if (this.CDN_ROOT.endsWith('/')) {
      this.CDN_ROOT = this.CDN_ROOT.slice(0, -1);
    }
    this.assets = {
      logo: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/logo.png`),
      avatar: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/avatar.png`),
      icons: {
        16: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-16.png`),
        32: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-32.png`),
        44: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-44.png`),
        64: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-64.png`),
        144: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-144.png`),
        192: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-192.png`),
        512: safeCDNUrl(`themes/${this.CLIENT_KEY}/images/icons-512.png`),
      }
    };    
    this.log = window?.reactory?.logging?.log ? console.log : () => { };
    this.debug = window?.reactory?.logging?.debug ? console.debug : () => { };
    this.warning = window?.reactory?.logging?.warning ? console.warn : () => { };
    this.error = window?.reactory?.logging?.error ? console.error : () => { };
    this.info = window?.reactory?.logging?.info ? console.info : () => { };
    this.stat = this.stat.bind(this);
    this.flushstats = this.flushstats.bind(this);
    this.publishstats = this.publishstats.bind(this);
    this.statistics = {
      __delta: 0,
      __keys: [],
      __lastFlush: null,
      __flushInterval: 5000,
      items: {}
    };
    this.__form_instances = {};
    this.trackFormInstance = this.trackFormInstance.bind(this);
    //bind internal queue listeners
    const that = this;
        
    this.amq.onReactoryPluginEvent('loaded', (data) => {
      setTimeout(() => {
        that.emit(ReactoryApiEventNames.onPluginLoaded, data);    
      }, 1500);
    });
    this.flushIntervalTimer = setInterval(this.flushstats.bind(this, true), 5000);
    this.__REACTORYAPI = true;
    this.goto = this.goto.bind(this);
    this.createNotification = this.createNotification.bind(this);
    this.getThemeResource = ThemeResource;
    this.getCDNResource = CDNResource;
    this.getUser = this.getUser.bind(this);
    this.extendClientResolver = this.extendClientResolver.bind(this);
    this.setFormTranslationMaps = this.setFormTranslationMaps.bind(this);
    this.setFormValidationMaps = this.setFormValidationMaps.bind(this);
    this.clearStoreAndCache = this.clearStoreAndCache.bind(this);
    this.init = this.init.bind(this);
    this.getSizeSpec = this.getSizeSpec.bind(this);
    this.getThemeMode = this.getThemeMode.bind(this);
    this.isDevelopmentMode = this.isDevelopmentMode.bind(this);
    this.setDevelopmentMode = this.setDevelopmentMode.bind(this);
    this.hydrate = this.hydrate.bind(this);
    this.getApiStatus = this.getApiStatus.bind(this);
    this.getLanguage = this.getLanguage.bind(this);
    this.setLanguage = this.setLanguage.bind(this);
    this.getSupportedLanguages = this.getSupportedLanguages.bind(this);
    this.fetchTranslationBundle = this.fetchTranslationBundle.bind(this);
    this.__uuid = localStorage.getItem("$reactory_instance_id$");
    if (this.__uuid === null) {
      this.__uuid = uuid();
      localStorage.setItem("$reactory_instance_id$", this.__uuid);
    }
    this.on(ReactoryApiEventNames.onApiStatusUpdate, this.loadPlugins.bind(this));
  }
  

  /**
   * Used to retrieve a anonymous JWT token for use in the application
   * when the user is not logged in, or when the user logs out.
   */
  private async getAnonToken() {
    const result = await this.login(REACTORY_APPLICATION_ANONUSER_EMAIL, REACTORY_APPLICATION_ANONUSER_PASSWORD);
    if (result && result.user.token) {
      this.setAuthToken(result.user.token);
    }
  }

  private emitProgress(step: InitProgressEvent['step'], status: InitProgressEvent['status'], label: string, error?: string, detail?: string) {
    this.emit(ReactoryApiEventNames.onInitProgress, { step, status, label, error, detail } as InitProgressEvent);
  }

  async init(): Promise<void> {
    this.emitProgress('apollo-client', 'active', 'Initializing GraphQL client');
    const {
      client,
      ws_link,
      clearCache
    } = await ReactoryApolloClient();

    this.clearCache = clearCache;
    this.client = client;
    this.ws_link = ws_link;
    this.emitProgress('apollo-client', 'done', 'Initializing GraphQL client');

    if (isNil(this.getAuthToken()) == true) {
      this.emitProgress('auth-token', 'active', 'Acquiring anonymous token');
      try {
        await this.getAnonToken();
        this.emitProgress('auth-token', 'done', 'Acquiring anonymous token');
      } catch (err) {
        this.emitProgress('auth-token', 'error', 'Acquiring anonymous token', err instanceof Error ? err.message : String(err));
        throw err;
      }
    } else {
      this.emitProgress('auth-token', 'active', 'Validating existing token');
      try {
        await this.getApiStatus();
        this.emitProgress('auth-token', 'done', 'Validating existing token');
      } catch (error) {
        this.emitProgress('auth-token', 'error', 'Validating existing token', error instanceof Error ? error.message : String(error));
        // non-fatal — will retry during app-level getApiStatus()
      }
    }

    this.emitProgress('hydrate', 'active', 'Restoring session data');
    await this.hydrate();
    this.emitProgress('hydrate', 'done', 'Restoring session data');

    this.emitProgress('i18n', 'active', 'Loading translations');
    try {
      await this.initi18n();
      this.emitProgress('i18n', 'done', 'Loading translations');
    } catch (err) {
      this.emitProgress('i18n', 'error', 'Loading translations', err instanceof Error ? err.message : String(err));
      // non-fatal — app can still function without translations
    }
  }

  /**
   * hydrate function is called to load variables from local storage that we want to 
   * have set in the SDK between sessions.
   */
  async hydrate() {
    this.$development_mode = await localForage.getItem<boolean>(storageKeys.developmentMode).then();
  }

  /**
   * Initializes the i18n instance for the application.
   *
   * The active language is resolved in this order: the user's persisted choice,
   * then the browser's preferred languages, then the application default. That
   * order is owned by `resolvePreferredLanguage` — i18next's own detector cannot
   * honour an in-app override, so the resolved value is handed to `init`
   * explicitly.
   *
   * Bundles for every supported language are loaded up front so switching
   * languages needs no round trip and a browser that asks for Afrikaans renders
   * Afrikaans on first paint.
   */
  async initi18n() {
    // Order: this device's explicit choice, then the account's persisted
    // preference, then the browser. `localStorage` stays first so a user is not
    // switched back by a stale profile from another machine, but the account
    // value is what makes the choice survive a *new* device — before this it was
    // per-device only.
    const accountLanguage = resolveAccountLanguage(
      (this.getUser() as any)?.loggedIn?.il8n?.locale
    );
    const preferredLanguage = accountLanguage || resolvePreferredLanguage();
    const languagesToLoad = languageCandidates(preferredLanguage);

    const $resources: any = {};
    const loadedNamespaces: string[] = [];

    const bundles = await Promise.all(
      languagesToLoad.map((language) => this.fetchTranslationBundle(language)),
    );

    // Adopt the server's language list when it provides one. Adding a locale
    // folder is then enough to make a language selectable.
    const serverLanguages = bundles.reduce<string[]>((all, bundle) => {
      if (bundle && bundle.languages && bundle.languages.length > 0) return bundle.languages;
      return all;
    }, []);

    if (serverLanguages.length > 0) {
      this.supportedLanguages = buildSupportedLanguages(serverLanguages);
    }

    bundles.forEach((bundle) => {
      if (!bundle) return;
      $resources[bundle.locale] = { ...(bundle.resources || {}) };
      this.loadedLanguages.add(bundle.locale);
      Object.keys(bundle.resources || {}).forEach((ns) => {
        if (loadedNamespaces.indexOf(ns) < 0) loadedNamespaces.push(ns);
      });
    });

    // Alias en <-> en-US so a browser asking for en-US resolves against the en
    // bundle and a stored en-US preference still finds resources.
    if ($resources['en'] && !$resources['en-US']) {
      $resources['en-US'] = { ...$resources['en'] };
      this.loadedLanguages.add('en-US');
    } else if ($resources['en-US'] && !$resources['en']) {
      $resources['en'] = { ...$resources['en-US'] };
      this.loadedLanguages.add('en');
    }

    const allNamespaces = Array.from(new Set([
      'reactory', 'booktutor', 'forms', 'common', 'reactor',
      ...loadedNamespaces,
    ]));

    // Never advertise a language that could not actually be loaded: when the
    // preferred bundle is missing, start in the first language that resolved.
    const activeLanguage = $resources[preferredLanguage]
      ? preferredLanguage
      : (languagesToLoad.find((language) => $resources[language]) || DEFAULT_LANGUAGE);

    if (activeLanguage !== preferredLanguage) {
      this.warning(`No translation bundle for "${preferredLanguage}"; starting in "${activeLanguage}"`);
    }

    await i18next
      .use(initReactI18next)
      .init({
        debug: this.isDevelopmentMode(),
        lng: activeLanguage,
        // The server normalises `en-US` to `en` and loads the `en` folder, so
        // the client must prefer `en` too. The previous order (`en-US` first)
        // was the opposite of the server's and only worked because both
        // bundles are aliased below. `en-US` stays as a last resort for a
        // deployment that removes the `en/` folder.
        fallbackLng: ['en', 'en-US'],
        supportedLngs: Array.from(new Set([
          ...this.supportedLanguages.map((language) => language.code),
          ...SUPPORTED_LANGUAGE_CODES,
          'en-US',
          'en',
        ])),
        // Treat a regional tag (af-ZA) as supported when its base language (af) is.
        nonExplicitSupportedLngs: true,
        ns: allNamespaces,
        defaultNS: allNamespaces.includes('reactory') ? 'reactory' : allNamespaces[0] || 'common',
        fallbackNS: allNamespaces,
        interpolation: {
          escapeValue: false
        },
        resources: $resources
      }).then();

    this.i18n = i18next;

    // Dates/numbers follow the *chosen* language, not the browser locale.
    // `moment` also needs its locale data pointed at the language — nothing did
    // this before, so moment-formatted dates stayed English.
    setLocaleProvider(() => (this.i18n ? this.i18n.language : undefined));
    registerMomentLocale(activeLanguage);
  }

  /**
   * Fetches one locale's translation bundles.
   *
   * The server returns one entry per namespace; they are merged into a single
   * `{ [ns]: translations }` map. A failure resolves to `null` rather than
   * throwing so a single unavailable locale never aborts application start-up.
   */
  async fetchTranslationBundle(language: string): Promise<{ locale: string, resources: { [ns: string]: any }, languages: string[] } | null> {
    const TRANSLATIONS = `
       query ReactoryTranslation($lang: String) {
        ReactoryTranslation(lang: $lang) {
          id
          locale
          languages
          i18n {
            id
            ns
            translations
          }
        }
      }
    `;

    try {
      const { data }: QueryResult = await this.graphqlQuery(TRANSLATIONS, { lang: language }).then();
      const payload: any = data ? (data as any).ReactoryTranslation : null;
      if (!payload) return null;

      const requested = normaliseLanguage(language);
      const locale = normaliseLanguage(payload.id || '');

      // The server keys bundles by the locale it actually resolved. If it
      // answers with a different language than requested — for example because
      // the locale folder is missing — accepting the payload would make the app
      // claim a language it cannot render. Reject it and let the caller fall
      // back instead.
      if (!locale) {
        this.warning(`Translation bundle for "${language}" carried no locale id`);
        return null;
      }
      if (locale !== requested) {
        this.warning(`Translation bundle locale mismatch: requested "${requested}" but server returned "${locale}"`);
        return null;
      }

      const resources: { [ns: string]: any } = {};

      if (lodash.isArray(payload.i18n) === true) {
        payload.i18n.forEach((entry: any) => {
          if (entry && entry.ns && entry.translations) {
            resources[entry.ns] = { ...(resources[entry.ns] || {}), ...entry.translations };
          }
        });
      }

      // The server derives these from the configured locale folders, so the
      // client does not need its own list.
      const languages = lodash.isArray(payload.languages)
        ? payload.languages.filter((entry: unknown): entry is string => typeof entry === 'string')
        : [];

      return { locale, resources, languages };
    } catch (error) {
      this.warning(`Could not load the "${language}" translation bundle`, { error });
      return null;
    }
  }

  /**
   * The language currently active in the i18n instance.
   */
  getLanguage(): string {
    if (this.i18n && this.i18n.language) return this.i18n.language;
    return getStoredLanguage() || DEFAULT_LANGUAGE;
  }

  /**
   * The languages the application can be switched into.
   */
  getSupportedLanguages(): Array<{ code: string, label: string }> {
    return (this.supportedLanguages || []).map((language) => ({ ...language }));
  }

  /**
   * Switches the active language: loads its bundle on demand when it was not
   * part of the start-up payload, persists the choice so it survives reloads
   * and outranks browser detection, then notifies listeners to re-render.
   */
  async setLanguage(language: string): Promise<string> {
    const target = normaliseLanguage(language);

    if (isSupportedLanguage(target) === false) {
      this.warning(`Ignoring unsupported language "${language}"`);
      return this.getLanguage();
    }

    if (this.i18n && this.i18n.isInitialized === false) {
      await this.initi18n();
    }

    // Rapid switches must not land out of order: a slow load for an earlier
    // request would otherwise overwrite a newer choice.
    const token = this.languageChangeToken + 1;
    this.languageChangeToken = token;

    if (this.loadedLanguages.has(target) === false) {
      const bundle = await this.fetchTranslationBundle(target);
      if (token !== this.languageChangeToken) return this.getLanguage();
      if (!bundle) {
        this.error(`Could not switch to "${target}": its translation bundle is unavailable`);
        return this.getLanguage();
      }

      Object.keys(bundle.resources || {}).forEach((ns) => {
        this.i18n.addResourceBundle(bundle.locale, ns, bundle.resources[ns], true, true);
      });
      this.loadedLanguages.add(bundle.locale);
    }

    if (token !== this.languageChangeToken) return this.getLanguage();

    await this.i18n.changeLanguage(target);

    if (token !== this.languageChangeToken) return this.getLanguage();

    // Keep the formatters in step with the language the UI just switched to.
    registerMomentLocale(target);

    setStoredLanguage(target);

    // Persist to the account as well, so the choice follows the user to a new
    // browser or device. Deliberately fire-and-forget and after the local
    // switch: the UI must change language even if the write fails, and an
    // anonymous visitor has no account to write to.
    this.persistUserLanguage(target).catch(() => undefined);

    this.emit(ReactoryApiEventNames.onLanguageChanged, target);

    return target;
  }

  /**
   * Writes the language preference to the signed-in user's profile.
   *
   * Returns false (rather than throwing) when there is no signed-in user or the
   * server rejects the write; the local choice is already applied and stored, so
   * a failure degrades to per-device behaviour instead of blocking the switch.
   */
  async persistUserLanguage(language: string): Promise<boolean> {
    const user: any = this.getUser();
    const userId = user && user.loggedIn && (user.loggedIn.id || user.loggedIn._id);
    if (!userId) return false;

    const SET_USER_LANGUAGE = gql`
      mutation SetUserLanguage($language: String!) {
        setUserLanguage(language: $language) {
          id
          il8n {
            locale
          }
        }
      }
    `;

    try {
      const result: any = await this.graphqlMutation(SET_USER_LANGUAGE, { language });
      if (result && Array.isArray(result.errors) && result.errors.length > 0) {
        this.warning(`Could not persist the language preference: ${result.errors[0].message}`);
        return false;
      }
      return true;
    } catch (error) {
      this.warning(`Could not persist the language preference for language "${language}"`);
      return false;
    }
  }

  clearStoreAndCache() {
    if (this.client) this.client.resetStore();
    if (this.clearCache) this.clearCache();
  }

  getThemeMode() {
    return localStorage.getItem("$reactory$theme_mode") || "light";
  }

  getSizeSpec() {
    let size = '??';

    const {
      innerHeight,
      outerHeight,
      innerWidth,
      outerWidth,
      screen
    } = window;

    const theme: ReactoryTheme = this.muiTheme;
    //theme.breakpoints.values.lg

    let view = 'landscape';

    if (window.innerHeight > window.innerWidth) {
      view = 'portrait';
    }

    let size_spec: any = {
      innerHeight,
      innerWidth,
      outerHeight,
      outerWidth,
      resolution: {
        width: screen.width * window.devicePixelRatio,
        height: screen.height * window.devicePixelRatio
      },
      ratio: window.devicePixelRatio,
      view,
      size
    }

    let _breakpoints = { xs: 0, sm: 600, md: 960, lg: 1280, xl: 1920 }


    if (theme && theme.breakpoints) {
      _breakpoints = theme.breakpoints.values;
    }

    if (innerWidth >= _breakpoints.xl) size = 'xl';
    if (innerWidth < _breakpoints.xl && innerWidth >= _breakpoints.lg) size = 'lg';
    if (innerWidth < _breakpoints.lg && innerWidth >= _breakpoints.md) size = 'md';
    if (innerWidth < _breakpoints.md && innerWidth >= _breakpoints.sm) size = 'sm';
    if (innerWidth < _breakpoints.sm && innerWidth >= _breakpoints.xs) size = 'xs';

    size_spec.size = size;
    return size_spec;
  };

  setFormTranslationMaps(maps: any) {
    this.formTranslationMaps = { ...this.formTranslationMaps, ...maps };
  }

  setFormValidationMaps(maps: any) {
    this.formValidationMaps = { ...this.formValidationMaps, ...maps };
  }

  extendClientResolver(resolvers: Resolvers) {
    const { client } = this;
    if (client && resolvers) {
      client.addResolvers(resolvers);
    }
  }

  createNotification(title: string, options: NotificationOptions | any = {}) {
    const that = this;
    that.log('_____ CREATE NOTIFICATION ______', { title, options });
    let defaultNotificationProps = {
      title,
      type: options.type || "info",
      showInAppNotification: true,
      config: {
        canDismiss: true,
        timeOut: 2500,
      }
    }

    if (options.props) {
      defaultNotificationProps.config = { ...defaultNotificationProps.config, ...options?.config }
    }

    if (options.showInAppNotification !== false) {
      that.emit(ReactoryApiEventNames.onShowNotification, { title: title, type: options.type, config: { ...options.config, ...options.props } });
      return;
    }

    const defaultNotificationProperties = {
      title: 'Reactory Notification',
      body: 'Reactory Notification Body',
      icon: `${ThemeResource('images/favicon.ico')}`,
      via: 'NotificationApi',
    };

    const checkNotificationPromise = () => {
      try {
        Notification.requestPermission().then();
      } catch (e) {
        return false;
      }
      return true;
    }

    const requestPermission = () => {
      if (checkNotificationPromise() === true) {
        Notification.requestPermission()
          .then((permission) => {
            if (permission === "granted") {
              that.createNotification(title, { ...defaultNotificationProperties, ...options, body: options.text || "" });
            }
          })
      } else {
        Notification.requestPermission(function (permission) {
          if (permission === "granted") {
            that.createNotification(title, { ...defaultNotificationProperties, ...options, body: options.text || "" });
          }
        });
      }
    };

    if (window && window.Notification) {

      switch (Notification.permission) {
        case "denied": {
          //denied notificaitons, use fallback
          // this.amq.raiseFormCommand("reactory.core.display.notification",
          //   {
          //     title: title,
          //     options: {
          //       ...defaultNotificationProperties,
          //       ...options
          //     }
          //   });
          // return;
          that.emit(ReactoryApiEventNames.onShowNotification, { title: title, type: options.type, config: options.props });
          return;
        }
        case "granted": {
          let notification = new Notification(title, { ...defaultNotificationProperties, ...options, body: options.text });
          setTimeout(notification.close.bind(notification), 4000);
          return;
        }
        case "default":
        default: {
          requestPermission();
        }
      }
    } else {
      this.log('Notification API not supported in this browser', { ...defaultNotificationProperties, ...options });;
    }

  }

  goto(where = "/", state = { __t: new Date().valueOf() }) {
    // redirect the user to the specified location
    window.location.href = where;
  }

  registerFunction(fqn, functionReference, requiresApi = false, signature = '< signature-not-set />') {
    this.log(`${signature} Registering function ${fqn}`, [functionReference, requiresApi]);
    if (typeof functionReference === 'function') {
      if (requiresApi === true) {
        this.$func[fqn] = (props) => {
          return functionReference({ ...props, api: this, reactory: this });
        };
      } else {
        this.$func[fqn] = functionReference;
      }
    }
  };

  publishstats() {
    this.publishingStats = true;
    if (this.statistics.__delta > 0) {
      this.log(`Flushing Collected Statistics (${this.statistics.__delta}) deltas across (${this.statistics.__keys.length}) keys`, []);
      const entries = this.statistics.__keys.map(key => this.statistics.items[key]);
      this.graphqlMutation(gql`mutation PublishStatistics($entries: [StatisticsInput]!){
                CorePublishStatistics(entries: $entries) {
                  id
                  reference
                  createdAt
                }
            }`, {
        entries
      }).then((publishResult) => {
        this.statistics = {
          __delta: 0,
          __keys: [],
          __lastFlush: null,
          __flushInterval: this.statistics.__flushInterval,
          items: {}
        };
        this.log('Statistics published and flushed', [publishResult]);
        this.publishingStats = false;
      }).catch((error) => {
        this.log(error.message, error);
        this.publishingStats = false;
      });
    }
  }

  flushstats(save) {
    if (save === true) {
      this.publishstats();
    } else {
      this.statistics = {
        __delta: 0,
        __keys: [],
        __lastflush: null,
        __flushinterval: this.statistics.__flushinterval,
        items: {}
      };
    }
  };

  stat(key, statistic) {

    try {
      if (this.statistics && this.statistics.items && this.statistics.items[key]) {
        this.statistics.items[key] = { ...this.statistics.items[key], ...statistic };
      } else {

        this.statistics.items[key] = statistic;
        this.statistics.__keys.push(key);
      }
      this.statistics.__delta += 1;
    } catch (statisticsCollectionError) {
      this.log(`Error capturing statistic`, { key, statistic, statisticsCollectionError });
    }

  };

  trackFormInstance(formInstance) {
    const self = this;
    self.log('ApiProvider.trackingFormInstance(formInstance)', [formInstance]);
    this.__form_instances[formInstance.instance_id] = formInstance;
    formInstance.on('componentWillUnmount', (instance) => {
      self.log('ApiProvider.trackingFormInstance(formInstance).on("componentWillUnmount")', [formInstance]);
      delete self.__form_instances[formInstance.state._instance_id];
    });
  }

  // The error logs of graphqlMutation and graphqlQuery leave the variables out:
  // they can hold schedule properties, run inputs or other values a user typed.
  graphqlMutation<T, V>(mutation,
    variables: V,
    options: any = { fetchPolicy: "no-cache", refresh: false },
    refetchQueries = []): Promise<FetchResult<T>> {
    const that = this;
    let $mutation = null;
    if (typeof mutation === 'string') {
      try {
        $mutation = gql(mutation);
      } catch (gqlError) {
        that.log(`Error occurred while creating the mutation document from input`, { mutation });
      }
    } else $mutation = mutation;

    return new Promise((resolve, reject) => {
      let mutation_options: MutationOptions<any, any> = { mutation: $mutation, variables };
      mutation_options.refetchQueries = refetchQueries;
      that.client.mutate<T>(mutation_options).then((result) => {
        resolve(result);
      }).catch((clientErr) => {
        that.log(`Error occured executing the mutation: ${clientErr.message}`, { $mutation, clientErr });
        const { graphQLErrors, networkError } = clientErr;
        if (graphQLErrors && graphQLErrors.length > 0) {
          graphQLErrors.forEach((error) => {
            that.error(`GraphQL Error: ${error.message}`, { error, options, mutation });
          });
        }
        if (networkError) {
          that.error(`Network Error: ${networkError.message}`, { networkError, options, mutation });

          const { result, statusCode } = networkError;

          if (statusCode === 401 || statusCode === 403) {
            that.log(`Unauthorized or Forbidden Error on mutation, triggering session expired logout`, { networkError, options, mutation });
            that.logout(false, 'session_expired').catch((logoutErr) => {
              that.error('Error during session expired logout from mutation:', logoutErr);
            });
          } else {
            that.createNotification(`🚨 Network Error: ${networkError.message}`, { type: 'error', canDismiss: true, timeout: 4000, showInAppNotification: true });
          }

        }
        
        reject(clientErr);
      });
    });
  }

  async graphqlQuery<T, V>(query,
    variables: V,
    options: any = { fetchPolicy: 'network-only' },
    queryDefinition: Reactory.Forms.IReactoryFormQuery = null): Promise<ApolloQueryResult<T>> {
    const that = this;
    let $query = null;
    if (typeof query === 'string') {
      try {
        $query = gql(query);
      } catch (gqlError) {
        that.log(`Error occurred while creating the query document from input`, { query, gqlError });
        that.createNotification('🚨 GRAPHQL ERROR IN QUERY CHECK LOG FOR DETAILS - Test the query in the Developer tools', { type: 'warning', canDismiss: true, timeout: 4000, showInAppNotification: true });
      }
    } else $query = query;

    try {
      const fetchPolicy = (typeof navigator !== 'undefined' && navigator.onLine === false)
        ? 'cache-only'
        : options.fetchPolicy;

      const result = await that.client.query<T, V>({
        query: $query,
        variables,
        fetchPolicy,
      });
      const { errors = [] } = result;
      if (errors.length > 0) {
        errors.forEach((error) => {
          if (error) {
            const { extensions } = error;
            if (extensions) {
              const { code } = extensions;
              if (code === 'INTERNAL_SERVER_ERROR') {
                //we know for certain the server had an unhandled error in the resolver chain.
                //the client may not cater for these errors, so we can by default warn the user
                //that the server reported an error - we should log and report the error
                //to the server side error reporting and tracing.
                that.error(`🚨 Server reported an internal error. This is should not occur, all errors need to be gracefully handled, with support info`, { error, options, query, queryDefinition });              
              }
            }
          }
        });
      }
      return result;
    } catch (queryError) {
      const { graphQLErrors, networkError } = queryError;
      if (networkError) {
        const { statusCode } = networkError;
        if (statusCode === 401 || statusCode === 403) {
          that.log(`Unauthorized or Forbidden Error on query, triggering session expired logout`, { networkError, options, query });
          that.logout(false, 'session_expired').catch((logoutErr) => {
            that.error('Error during session expired logout from query:', logoutErr);
          });
        } else {
          that.createNotification(`🚨 Network Error: ${networkError.message}`, { type: 'error', canDismiss: true, timeout: 4000, showInAppNotification: true });
        }
      }
      throw queryError;
    }
  }

  async afterLogin(loginResult: Reactory.Client.ILoginResult): Promise<Reactory.Models.IApiStatus> {
    this.setAuthToken(loginResult.user.token);
    const { client, ws_link, clearCache } = await ReactoryApolloClient();
    this.client = client;
    this.clearCache = clearCache;
    return this.status({ emitLogin: true, forceLogout: true });
  }

  loadComponent(Component, props, target) {
    if (!Component)
      Component = () => (<p>No Component Specified</p>);
    attachComponent(Component, props, target);
  }

  loadComponentWithFQN(fqn, props, target) {
    let Component = this.getComponent(fqn);
    this.loadComponent(Component, props, target);
  }

  renderForm(componentView, wrap: boolean = true) {
    const that = this;

    // if wrap is false, we will not wrap the component in the
    // we just return the component view.
    if (wrap === false) return (<React.Fragment>{componentView}</React.Fragment>)

    return (<React.Fragment>
      <CssBaseline />
      <Provider store={that.reduxStore}>
        <ApolloProvider client={that.client}>
          <ThemeProvider theme={that.muiTheme}>
            <Router>
              <ReactoryProvider reactory={that}>
                {componentView}
              </ReactoryProvider>
            </Router>
          </ThemeProvider>
        </ApolloProvider>
      </Provider>
    </React.Fragment>);
  }


  /**
   * Function call to render a reactory form component.
   * @param form 
   */
  reactoryForm(form: Reactory.Forms.IReactoryForm): React.ReactElement {
    const ReactoryFormComponent = this.getComponent('core.ReactoryForm') as React.FunctionComponent<Reactory.Client.IReactoryFormProps<unknown>>;
    return <ReactoryFormComponent formDef={form} />
  }

  /**
   * The forms function is executed when the application starts up and 
   * can be called from any component that has the reactory property injected
   * via the component registed..
   * @param bypassCache - if true it will always bypass the cache and and fetch the latest list from 
   * the server.
   * @returns - Promise that contains the formSchemas for the user logged in user.
   */
  async forms(bypassCache: boolean = false): Promise<Reactory.Forms.IReactoryForm[]> {
    const that = this;
    const { debug } = this;
    this.emitProgress('forms', 'active', 'Loading form definitions');
    const refresh = async () => {

      const FORMS_QUERY = `
      query ReactoryForms {
        ReactoryForms {
          ${FORM_QUERY_SEGMENTS.FORM_CORE_ELEMENTS}          
        }
      }
      `;

      const tempSchema: Partial<Reactory.Forms.IReactoryForm> = {
        schema: {
          type: 'string',
          title: ''
        },
        uiSchema: {
          'ui:widget': 'HiddenWidget',
          'ui:options': {
            showSubmit: false,
            style: {
              display: 'none',
              height: '0px',
            }
          },
        },
      }

      const result = await that.graphqlQuery<{ ReactoryForms: Reactory.Forms.IReactoryForm[] }, any>(FORMS_QUERY, {}, { fetchPolicy: 'network-only' });
      const { errors = [], data = { ReactoryForms: [] } } = result;
      const { ReactoryForms } = data;

      if (errors.length > 0) {
        errors.forEach((err, erridx) => {
          debug(`GraphQL ReactoryForms result error #${erridx}`, { err });
        })
      }

      const ReactoryForm = that.getComponent('core.ReactoryForm') as React.FC<Reactory.Client.IReactoryFormProps<unknown>>;
      if (ReactoryForms && ReactoryForms.length > 0) {
        let modified: boolean = false;
        // that.formSchemas = [];
        ReactoryForms.forEach((formDef: Reactory.Forms.IReactoryForm, formDefIndex) => {    
          if (that.formSchemaMap[formDef.id]) {  
            const _hash = that.utils.hashCode(JSON.stringify(formDef));
            if (that.formSchemaMap[formDef.id].hash === _hash) {
              // continue to the next form
              // there is no change in the form structure, so we can skip
              return;
            } else {
              that.formSchemaMap[formDef.id] = { 
                form: formDef, 
                lastFetch: new Date(), 
                hash: _hash,
                index: that.formSchemaMap[formDef.id].index                 
              };
              modified = true;
            }
          }  else {
            const index = that.formSchemas.push(formDef);
            that.formSchemaMap[formDef.id] = { 
              form: formDef, 
              lastFetch: new Date(), 
              hash: that.utils.hashCode(JSON.stringify(formDef)),
              index: index - 1
            };
            modified = true;
          }  
          
          // A form must explicitly be set to false 
          // to not register as a component.
          if (formDef.registerAsComponent !== false && modified === true) {            
            const ReactoryComponent: React.FC<any> = (props: any) => {              
              try {
                let $children = null;
                if (props.children) {
                  $children = props.children;
                  delete props.children;
                }
                const renderedCompnent = that.renderForm(
                  <ReactoryForm
                    formId={formDef.id}
                    key={`${formDefIndex}`}
                    formData={formDef.defaultFormValue || props.formData || props.data}
                    before={props.before}
                    {...props}                    
                  >{$children}
                  </ReactoryForm>, formDef.wrap === true);                
                if (renderedCompnent) {
                  return renderedCompnent;
                } else {
                  return <Typography>{formDef.id} returned empty</Typography>
                }
              } catch (error) {
                return <Typography>{formDef.id} returned an error</Typography>
              }
            };
            that.registerComponent(
              formDef.nameSpace,
              formDef.name,
              formDef.version,
              ReactoryComponent,
              formDef.tags,
              formDef.roles,
              true,
              [],
              'form');
          }
        });
        that.formSchemaLastFetch = new Date();
        return ReactoryForms;
      }
    };

    try {
      if (that.formSchemaLastFetch !== null && that.formSchemaLastFetch !== undefined && bypassCache === false) {
        if (moment(that.formSchemaLastFetch).add(5, 'minutes').isBefore(moment())) {
          await refresh();
        }
      } else { await refresh() };
      this.emitProgress('forms', 'done', 'Loading form definitions', undefined, `${that.formSchemas.length} form(s) loaded`);
    } catch (err) {
      this.emitProgress('forms', 'error', 'Loading form definitions', err instanceof Error ? err.message : String(err));
      throw err;
    }

    return that.formSchemas;
  }

  /**
   * Drops cached form definitions and, when no id is supplied, the fetch
   * watermark.
   *
   * The server returns a *role filtered* form list, so a list fetched before a
   * session was established (anonymous, or mid auth-handshake) is not valid for
   * the authenticated user. Callers clear the cache on an auth transition so
   * such a list can never leak into — or outlive — a login state.
   *
   * Passing a `formId` drops only that definition. It is used by the per-form
   * Retry affordance so a failed resolution can be re-attempted without
   * discarding an otherwise valid list (and without forcing the rest of the
   * page to re-resolve). The list watermark is left intact in that case: the
   * list itself is still the list the server returned for this session.
   */
  clearFormCache(formId?: string): void {
    if (formId) {
      this.formSchemas = this.formSchemas.filter((form) => form.id !== formId);
      delete this.formSchemaMap[formId];
      return;
    }

    this.formSchemas = [];
    this.formSchemaMap = {};
    this.formSchemaLastFetch = null;
  }

  /**
   * Returns a form with the specific id.
   *
   * Before calling this function ensure that the forms function has been called. Otherwise
   * the function will throw and error.
   *
   * A form that is not yet in the cached list is fetched by id rather than
   * giving up: the list is role filtered on the server and held for a window, so
   * a form the caller may legitimately open can be missing from it. Returning
   * `null` in that case used to be permanent — the caller had no way to recover
   * without reloading the page.
   *
   * @param id - string id.
   * @param onFormUpdated - invoked with the resolved form, or with an error when
   *   the form cannot be resolved (so callers can surface a real state instead of
   *   waiting forever).
   * @returns the cached definition when present (possibly still incomplete),
   *   otherwise `undefined` while the by-id fetch is in flight.
   */
  form(id: string, 
    onFormUpdated: (formDef: Reactory.Forms.IReactoryForm, error?: Error) => void = null,
    options?: any
  ) {
    const that = this;
    const { formSchemas = [] } = this;

    if (formSchemas.length === 0) {
      that.error('No forms have been loaded. Ensure the forms function is called before calling form(id)');
      throw new Error('No forms have been loaded. Ensure the forms function has been called before calling form(id)');
    }

    const $formDef = lodash.find(formSchemas, { id });

    const FORM_QUERY = `
    query ReactoryFormGetById($id: String!, $options: Any) {
      ReactoryFormGetById(id: $id, options: $options) {
        ${FORM_QUERY_SEGMENTS.FORM_CORE_ELEMENTS}
        ${FORM_QUERY_SEGMENTS.FORM_SCHEMAS}        
        ${FORM_QUERY_SEGMENTS.ADDITIONAL}
      }
    }`;

    // Fetch by id when the form is absent from the list *or* present but still
    // incomplete. Absence is a normal condition (role filtering / pre-auth
    // fetch), not a reason to fail permanently.
    if (!$formDef || !$formDef.__complete__) {
      that.graphqlQuery<any, any>(FORM_QUERY, { id, options }, { fetchPolicy: 'network-only' }).then(({ data, errors = [] }) => {
        const resolved = data?.ReactoryFormGetById;

        if (!resolved) {
          // The server answered but had nothing for this id — an unknown form, or
          // one whose roles the caller does not satisfy. Report it so the caller
          // can render an error/retry state rather than loading indefinitely.
          if (errors && errors.length > 0) {
            that.error(`Could not get the form component data for ${id}`, { errors });
          }
          if (onFormUpdated) onFormUpdated(null, new Error(`Form "${id}" could not be resolved`));
          return;
        }

        const completed = { ...resolved, __complete__: true } as Reactory.Forms.IReactoryForm;
        const index = lodash.findIndex(that.formSchemas, { id });

        if (index < 0) {
          // Adopt the fetched form so subsequent lookups are served locally.
          that.formSchemas = [...that.formSchemas, completed];
          that.formSchemaMap[id] = {
            form: completed,
            lastFetch: new Date(),
            hash: that.utils.hashCode(JSON.stringify(completed)),
            index: that.formSchemas.length - 1,
          };
        } else {
          that.formSchemas[index] = completed;
        }

        if (onFormUpdated) {
          onFormUpdated(completed, null);
        }

        that.emit(`onReactoryFormDefinitionUpdate::${id}`, completed);
      }).catch((err) => {
        if (onFormUpdated) onFormUpdated(null, err);
        that.error('Could not get the form component data', { err })
      });
    }

    return $formDef;
  }

  async raiseFormCommand(commandId, commandDef, formProps) {
    const self = this;
    if (commandDef.action && commandDef.action === 'component') {
      const componentToMount = commandDef.component.componentFqn;
      const _formData = formProps.formData || formProps.formContext.formData;
      this.showModalWithComponentFqn(componentToMount, commandDef.title, { formData: _formData }, { open: true }, null, false, null);
    }

    if (commandDef.hasOwnProperty('graphql')) {
      if (commandDef.graphql.hasOwnProperty('mutation')) {

        let variables = {};
        if (commandDef.graphql.mutation.variables) {
          let data = formProps.formData || formProps.formContext.formData;
          variables = objectMapper(data, commandDef.graphql.mutation.variables);
        }
        if (commandDef.graphql.mutation.staticVariables) {
          variables = { ...commandDef.graphql.mutation.staticVariables, ...variables };
        }

        let mutationText = gql`${commandDef.graphql.mutation.text}`;
        let mutationResult = await this.graphqlMutation(mutationText, { ...variables }).then(result => {
          if (commandDef.graphql.mutation.onSuccessMethod && commandDef.graphql.mutation.onSuccessMethod == 'refresh') {
            self.log(`EXECUTING FORM REFRESH:: ${JSON.stringify(mutationResult)}`);
            formProps.formContext.refresh();
          }

          if (commandDef.graphql.mutation.onSuccessMethod && commandDef.graphql.mutation.onSuccessMethod == 'notification') {

            self.log(`______ MUTATION NOTIFICATION _______`);

            const resultMap = commandDef.graphql.mutation.resultMap || { '*': '*' };
            let notificationProperties = {
              ...(commandDef.graphql.mutation.notificationProperties || {}),
              ...(objectMapper(mutationResult, resultMap))
            };

            self.createNotification(notificationProperties.title || 'No Title', notificationProperties.options || {});
          }
        });

        return mutationResult;
      }

      // TODO IMPLEMENT QUERY

    }

    if (commandId.indexOf('workflow') === 0) {
      return await this.startWorkFlow(commandId, formProps);
    } else {
      this.amq.raiseFormCommand(commandId, formProps);
    }

  }

  startWorkFlow(workFlowId, data) {
    //this.amp.raiseWorkFlowEvent(workFlowId, data);
    const that = this;
    return new Promise((resolve, reject) => {
      that.client.query({
        query: that.mutations.System.startWorkflow,
        variables: { name: workFlowId, data },
        fetchPolicy: 'network-only'
      }).then((result) => {
        if (result.data.startWorkflow === true) {
          resolve(true);
        } else {
          resolve(false);
        }
      }).catch((clientErr) => {
        console.error('Error starting workflow', clientErr);
        resolve(anonUser);
      });
    });
  }

  onFormCommandEvent(commandId, func) {
    this.amq.onFormCommandEvent(commandId, func);
  }

  /**
   * Checks if there is an overlap between the item roles and the user roles. 
   * @param itemRoles - A string[] that represents the allowed roles for the item we want to check. 
   * @param userRoles - The user roles as a string[] that we are checking against.  When no roles are provided the logged in account roles are used.
   * @param organization - Provide a organization if the membership should be checked for a specific organization 
   * @param business_unit - Provide a businessUnit item if the membership should be check for access to a specific business unit
   * @param user_memberships - Provide a memberships[] array to check
   * @returns 
   */
  hasRole(itemRoles = [], userRoles = null, organization?: Reactory.Models.IOrganization, business_unit?: Reactory.Models.IBusinessUnit, user_memberships?: Reactory.Models.IMembership[]) {
    let comparedRoles = userRoles || [];
    const {
      debug,
    } = this;

    if (itemRoles.length === 1 && itemRoles[0] === '*')
      return true;

    if (userRoles === null) {
      const loggedInUser = this.getUser().loggedIn;

      if (organization === null || organization === undefined) {
        comparedRoles = loggedInUser?.roles;
      } else {
        //if there is a organization_id, we check if there is a membership that has the organization id
        let $memberships = user_memberships || loggedInUser?.memberships;
        if ($memberships && $memberships.length > 0) {
          const matched_memberships: Reactory.Models.IMembership[] = lodash.filter($memberships, (membership: Reactory.Models.IMembership) => {

            if (!membership.organization) return false;

            if (membership.organization.id === organization.id) {
              //if the business unit parameter is null, we only care about the organization role.
              //but if the membership we are checking against does have a business unit, we should
              //not use it as a comparable, so we only return true if the membership businessUnit is null.
              if ((business_unit === null || business_unit === undefined) && membership.businessUnit === null) return true;

              //we comapre the business units if there is one of either element
              //@ts-ignore
              if (business_unit && business_unit.id && membership.businessUnit && membership.businessUnit.id) {
                //@ts-ignore
                return business_unit.id === membership.businessUnit.id;
              }
              //not enough information for us to determine there is a match,
              //so return false.
              debug('hasRole() -> false|Not enough information to determine if the user has the role', { business_unit, membership });
              return false;
            }
          });

          if (matched_memberships.length > 0) {
            comparedRoles = [];
            matched_memberships.forEach((membership: Reactory.Models.IMembership) => {
              if (membership.roles) {
                comparedRoles.push(...membership.roles);
              }
            });
            //create a unique list of the roles.
            comparedRoles = lodash.uniq(comparedRoles);
          }
        }
      }
    }

    const result = intersection(itemRoles, comparedRoles);
    return result.length >= 1;
  }

  isAnon() {
    return this.hasRole(['ANON'], this.$user.roles) === true;
  }

  addRole(user, organization, role = 'USER') {
    return true;
  }

  removeRole(user, organization, role = 'USER') {
    return true;
  }

  getMenus() {
    const user = this.getUser();
    const { menus } = user;
    return menus || [];
  }

  getTheme(): Reactory.UX.IReactoryTheme {
    try {
      const user = this.getUser();
      const { activeTheme } = user;
      //add theme extension
      const extensions: any = {
        reactory: {
          icons
        }
      };
      // ORG-014: a theme resolved for the active organization wins over the
      // server-resolved client theme. This method remains the single place the
      // shell learns the effective theme - App.applyTheme reads only this.
      if (this.$themeOverride) return { ...this.$themeOverride, extensions };
      return { ...(activeTheme as Reactory.UX.IReactoryTheme), extensions };
    } catch (error) {
      this.log(`Error getting theme for the logged in user: ${error.message}`, error);
      throw error;
    }

  }

  /**
   * Publishes (or clears) the theme resolved from the active organization.
   *
   * Called by `OrganizationThemeService` (ORG-014). Passing `null` restores the
   * server-resolved client theme; a caller must never pass a partially built
   * theme, because `getTheme()` is what `createTheme()` consumes.
   */
  setThemeOverride(theme: Reactory.UX.IReactoryTheme | null): void {
    this.$themeOverride = theme ?? null;
  }

  /** The organization theme currently overriding the client theme, if any. */
  getThemeOverride(): Reactory.UX.IReactoryTheme | null {
    return this.$themeOverride ?? null;
  }

  getRoutes() {
    const user = this.getUser();
    const { routes } = user;
    return routes || [];
  }

  getApplicationRoles(): string[] {
    const { roles } = this.getUser()?.loggedIn ?? {};
    return roles || [];
  }

  setUser(user) {
    this.$user = user;
    // Persist under this application's own key so a second client app sharing
    // the origin cannot read (or overwrite) our login snapshot.
    writeLoggedInUser(user, this.CLIENT_KEY);
  }

  setAuthToken(token) {
    // Store under this application's own key so a second client app can never
    // read, overwrite or clear it — see the note in `./local`.
    writeAuthToken(token, this.CLIENT_KEY);
  }

  getAuthToken() {
    return readAuthToken(this.CLIENT_KEY);
  }

  setLastUserEmail(email) {
    localStorage.setItem(storageKeys.LastLoggedInEmail, email);
  }

  getLastUserEmail() {
    localStorage.getItem(storageKeys.LastLoggedInEmail);
  }


  private reportedFqnResolutions = new Set<string>();

  /**
   * The register entry for an FQN, resolved by version (see
   * componentResolution.ts). Each non-exact resolution is reported once.
   */
  findComponentEntry(fqn: Reactory.FQN): Reactory.Client.IReactoryComponentRegister[string] | undefined {
    const { key, note, warn } = resolveComponentKey(fqn, this.componentRegister as Record<string, unknown>);
    if (note && !this.reportedFqnResolutions.has(fqn)) {
      this.reportedFqnResolutions.add(fqn);
      if (warn) this.warning(`Component FQN: ${note}`);
      else this.debug(`Component FQN: ${note}`);
    }
    return key ? this.componentRegister[key] : undefined;
  }

  registerComponent(
    nameSpace: string,
    name: string,
    version: string = '1.0.0',
    component: any = EmptyComponent,
    tags: string[] = [],
    roles: string[] = ['*'],
    wrapWithApi: boolean = false,
    connectors: any[] = [],
    componentType: string = 'component',
    errorBoundary: boolean = true) {
    const fqn = `${nameSpace}.${name}@${version}`;
    if (isEmpty(nameSpace))
      throw new Error(`nameSpace is required for component registration: ${fqn}`);
    if (isEmpty(name))
      throw new Error(`name is required for component registration: ${fqn}`);
    if (isNil(component))
      throw new Error(`component is required to register component: ${fqn}`);

    this.componentRegister[fqn] = {
      nameSpace,
      name,
      version,
      component,
      tags,
      roles,
      connectors,
      useReactory: wrapWithApi === true,
      useErrorBoundary: errorBoundary === true,
      componentType
    };
    this.emit(ReactoryApiEventNames.onComponentRegistered, { fqn, component: this.componentRegister[fqn] });
  }

  getComponentsByType(componentType: string = 'component'): Reactory.Client.IReactoryComponentRegister {
    let _components: Reactory.Client.IReactoryComponentRegister = {};
    Object.keys(this.componentRegister).forEach((fqn) => {
      if (this.componentRegister[fqn].componentType === componentType) {
        _components[fqn] = this.componentRegister[fqn];
      }
    });
    return _components;
  };

  getComponent<T>(fqn): T {
    if (fqn === undefined)
      throw new Error('NO NULL FQN');
    try {
      const found = this.findComponentEntry(fqn);
      if (found && found.component) {
        let ComponentToReturn = found.component as T;
        if (found.useReactory === true) {
          ComponentToReturn = withReactoryOnce(ComponentToReturn);
        }
        return ComponentToReturn as T;
      }
      return null; //we must return null, because the component is not found, we cannot automatically return the not found component, that is the responsibility of the component
    } catch (err) {
      this.log(`Bad component name ${err.message}`, fqn);
      if (this.componentRegister && this.componentRegister['core.NotFound@1.0.0']) {
        return this.getNotFoundComponent() as T;
      }
    }
  }


  getComponents<TComponents>(componentFqns: Reactory.Client.ComponentDependency[] = []): TComponents {
    //@ts-ignore
    let componentMap: TComponents = {};
    const { 
      componentRegister, 
      log, 
      getNotFoundComponent,
      getNotAllowedComponent,
      hasRole 
    } = this;

    componentFqns.forEach(fqn => {
      let component = null;
      let $name: string = '';
      if (typeof fqn === 'string') {
        component = this.findComponentEntry(fqn);
        try {
          if (component) {
            const canUserCreateComponent = isArray(component.roles) === true ? this.hasRole(component.roles) : true;
            $name = component.name;
            componentMap[component.name] = canUserCreateComponent === true ? component.component : this.getNotAllowedComponent(component.name);
            if (component.useReactory === true) {
              componentMap[$name] = withReactoryOnce(componentMap[$name]);
            }
          } else {
            $name = componentPartsFromFqn(fqn).name;
            componentMap[$name] = this.getNotFoundComponent();
          }
        } catch (e) {
          log('Error Occured Loading Component Fqns', [fqn]);
        }
      }
      if (typeof fqn === 'object') { 
        const lookupFqn = fqn.fqn || fqn.id;
        component = this.findComponentEntry(lookupFqn);
        try {
          if (component) {
            const canUserCreateComponent = isArray(component.roles) === true ? hasRole(component.roles) : true;
            $name = component.name;
            componentMap[$name] = canUserCreateComponent === true ? component.component : getNotAllowedComponent(component.name);
            if (component.useReactory === true) {
              componentMap[$name] = withReactoryOnce(componentMap[$name]);
            }
          } else {
            $name = componentPartsFromFqn(lookupFqn).name;
            componentMap[$name] = getNotFoundComponent();
          }
        } catch (e) {
          log('Error Occured Loading Component Fqns', [lookupFqn]);
        }
      }
    });
    return componentMap;
  }

  getGlobalComponents() {
    const components = [];
    const that = this;
    const { componentRegister } = this;
    const GLOBAL_REGEX_PATTERN = /.\$GLOBAL\$/;
    Object.keys(componentRegister).forEach((componentKey) => {
      if (GLOBAL_REGEX_PATTERN.test(componentKey) === true) {
        const { roles, component } = componentRegister[componentKey];
        if (isArray(roles) === true) {
          if (that.hasRole(roles) === true) components.push(component)
        } else {
          components.push(component);
        }
      }
    });

    return components;
  }

  getNotFoundComponent(notFoundComponent = 'core.NotFound@1.0.0'): Reactory.Client.ValidComponent<any> {
    if (this.componentRegister && this.componentRegister[notFoundComponent]) {
      return this.componentRegister[notFoundComponent].component as Reactory.Client.ValidComponent<any>;
    } else {
      return () => (
        <div>Component Find Failure, please check component registry and component name requested</div>);
    }
  }

  getNotAllowedComponent(notAllowedComponentFqn = 'core.NotAllowed@1.0.0'): Reactory.Client.ValidComponent<any> {
    if (this.componentRegister && this.componentRegister[notAllowedComponentFqn]) {
      return this.componentRegister[notAllowedComponentFqn].component as Reactory.Client.ValidComponent<any>;
    } else {
      return (React.forwardRef((props, context) => (<div>Access Denied</div>)));
    }
  }

  mountComponent(ComponentToMount, props, domNode, theme = true, callback?) {    
    if (theme === true) {
      // @ts-ignore
      ReactDOM.createPortal(<ComponentToMount {...props} />, domNode);
    } else {
      renderIntoNode(domNode, <ComponentToMount {...props} />, callback);
    }
  }

  showModalWithComponentFqn(componentFqn, title = '', props = {}, modalProps = {}, domNode = null, theme = true, callback) {
    const ComponentToMount = this.getComponent(componentFqn);
    return this.showModalWithComponent(title, ComponentToMount, props, modalProps, domNode, theme, callback);
  }

  showModalWithComponent(title = '', ComponentToMount, props, modalProps: any = {}, domNode = null, theme = true, callback) {
    const that = this;
    const FullScreenModal = that.getComponent<React.FC>('core.FullScreenModal');
    const _modalProps: any = { ...modalProps };
    if (modalProps.open === null || modalProps.open === undefined) _modalProps.open = true;
    else _modalProps.open = modalProps.open === true;
    _modalProps.title = title;
    let _domNode = domNode || reactoryDomNode();
    if (isNil(_modalProps.onClose) === true) {
      _modalProps.onClose = () => {
        _modalProps.open = false;
        setTimeout(() => {
          that.unmountComponent(_domNode);
        }, 2000);
      };
    }
    const ModalMounted = () => (<FullScreenModal {..._modalProps}> <ComponentToMount {...props} /> </FullScreenModal>);
    this.mountComponent(ModalMounted, {}, _domNode, true, callback);
    return _domNode;
  }

  createElement(ComponentToCreate, props) {
    return React.createElement(ComponentToCreate, props);
  }

  unmountComponent(node) {
    return unmountNode(node);
  }

  isLoggingOut = false;
  async logout(refreshStatus = true, reason?: string) {
    if (this.isLoggingOut === true) return;
    this.isLoggingOut = true;
    try {
      // Clear only this application's token; other client apps keep theirs.
      clearAuthToken(this.CLIENT_KEY);
      this.clearStoreAndCache();
      await this.getAnonToken();
      const { client } = await ReactoryApolloClient();
      this.client = client;
      await this.forms(true);
      this.setUser(anonUser);
      const logoutEventData = reason ? { reason } : undefined;
      if (refreshStatus === true) {
        try {
          await this.status({ emitLogin: false, forceLogout: true });
        } catch (statusErr) {
          this.error('Error refreshing status during logout:', statusErr);
        }
      }
      this.emit(ReactoryApiEventNames.onLogout, logoutEventData);
    } catch (logoutError) {
      this.error('Error during logout, forcing anon state:', logoutError);
      this.setUser(anonUser);
      this.emit(ReactoryApiEventNames.onLogout, reason ? { reason } : undefined);
    } finally {
      this.isLoggingOut = false;
    }
  }

  getLastValidation() {
    return this.lastValidation;
  }

  getTokenValidated() {
    return this.tokenValidated;
  }

  getUser(): Reactory.Models.IApiStatus {
    if (!this.$user) this.$user = ReactoryLoggedInUser();
    return this.$user;
  }

  saveUserLoginCredentials(provider, props) {
    //username, password, loginResult
    return this.graphqlMutation(gql`mutation AddUserCredentials($provider: String!, $props: Any){
            addUserCredentials(provider: $provider, props: $props)
        }`, {
      provider,
      props
    });
  }

  getUserLoginCredentials(provider) {
    return this.graphqlQuery(gql`query GetUserCredentials($provider: String!) {
            getUserCredentials(provider: $provider) {
                provider
                props
                lastLogin
            }
        }`, { provider });
  }

  async storeObjectWithKey(key, objectToStore, indexDB: boolean = false, cb = (err) => { }): Promise<void> {
    if (!indexDB) return localStorage.setItem(key, JSON.stringify(objectToStore));
    else return await localForage.setItem(key, objectToStore, cb);
  }

  async readObjectWithKey(key, indexDB: boolean = false) {
    if (!indexDB) return JSON.parse(localStorage.getItem(key));
    else return JSON.parse(await localForage.getItem(key))
  }

  async deleteObjectWithKey(key, indexDB: boolean = false) {
    if (!indexDB) return localStorage.removeItem(key);
    else await localForage.removeItem(key);
  }

  private async getApiStatus(scope: ApiStatusQueryScope[] = ['application'], theme?: string, mode?: string): Promise<Partial<Reactory.Models.IApiStatus> | Reactory.Models.IApiStatus> {
    const that = this;
    const query = ApiStatusQueryFactory(scope);
    const variables = { 
      theme: theme || that.$user?.theme, 
      mode: mode || that.getThemeMode() 
    };
    try {
      const result = await that.graphqlQuery<Partial<{ apiStatus: Reactory.Models.IApiStatus }>, {}>(query, variables, { fetchPolicy: 'network-only' });
      that.emit(ReactoryApiEventNames.onApiStatusUpdate, { ...result, offline: false, scope });

      // The server reports *why* a session-backed token was refused, instead of
      // silently answering as an anonymous request. Surface it distinctly so a
      // token presented to the wrong application is not mistaken for a sign-out.
      const apiStatus = result?.data?.apiStatus;
      const authReason = (apiStatus as any)?.authReason;
      if (authReason) {
        that.log(`Auth token refused by the server: ${authReason}`, { authReason, level: 'warn' });
        if (authReason === 'session_client_mismatch') {
          // A token minted for a different application is not this app's to keep.
          clearAuthToken(that.CLIENT_KEY);
          that.createNotification('Active session belongs to another application', {
            type: 'warning',
            canDismiss: true,
            timeout: 6000,
            showInAppNotification: true,
          });
        }
      }

      return apiStatus;
    } catch (apiStatusError) {
      //check if the error is a network error    
      if (apiStatusError.name && apiStatusError.name === 'ApolloError') {
        const {
          networkError,
          graphQLErrors,
          protocolErrors,
        } = apiStatusError as ApolloError;

        if (networkError && (networkError as ServerError).statusCode === 401) {
          that.log('Session expired (401 on getApiStatus), logging out with session_expired reason');
          await that.logout(false, 'session_expired');
          that.setUser(anonUser);
          return anonUser;          
        }

        if (graphQLErrors && graphQLErrors.length > 0) {
          graphQLErrors.forEach((gqlError) => {
            that.error(`GraphQL Error: ${gqlError.message}`, gqlError);
          });
        }

        if (protocolErrors && protocolErrors.length > 0) {
          protocolErrors.forEach((protocolError) => {
            that.error(`Protocol Error: ${protocolError.message}`, protocolError);
          });
        }
      }
      if (apiStatusError.name === 'ApolloClientNotReady') {
        that.error('ApolloClient not ready, check the client configuration', { apiStatusError });
      } else {
        that.error(`${apiStatusError?.name || 'Unspecified'} Error occurred while fetching the API status: ${apiStatusError.message}`, { apiStatusError });
      }
      that.error(`Error occurred while fetching the API status: ${apiStatusError?.message}`, { apiStatusError });
      throw apiStatusError;
    }
  }

  async status(options?: Reactory.Client.IApiStatusRequestOptions): Promise<Reactory.Models.IApiStatus> {
    const that = this;
    const currentStatus = this.$user as Reactory.Models.IApiStatus;
    const $options = options || {} as Reactory.Client.IApiStatusRequestOptions;
    if (!this.client) throw new Error('ApolloClient not ready')

    this.emitProgress('api-status', 'active', 'Fetching application configuration');
    try {
      const apiStatus: Reactory.Models.IApiStatus = await this.getApiStatus([
        'application', 
        'loggedIn',
        'colorSchemes',
        'menus',
        'messages',
        'routes',
        'theme',
        'navigationComponents',
        'plugins'
      ], $options.theme, $options.mode) as Reactory.Models.IApiStatus;
      if(!apiStatus) {
        this.emitProgress('api-status', 'error', 'Fetching application configuration', 'API returned empty status');
        return currentStatus;
      }

      if (apiStatus.status === "API OK") {
        // The server rejected the bearer token as an ended session but still
        // answered the request as the anonymous account with HTTP 200 (the
        // `['jwt', 'anonymous']` strategy chain falls through). Treat it as the
        // sign-out it is: emit the logout event so the shell redirects to the
        // login route instead of rendering the anonymous catalog in place.
        if (isSessionExpiredApiStatus(apiStatus)) {
          that.log('Session expired (authReason on status), logging out with session_expired reason');
          await that.logout(false, 'session_expired');
          that.setUser(anonUser);
          return anonUser;
        }

        that.setUser({ ...apiStatus });
        that.lastValidation = moment().valueOf();
        that.tokenValidated = true;
      
        if ($options.emitLogin === true)
          that.emit(ReactoryApiEventNames.onLogin, that.getUser());
        if (apiStatus.messages && isArray(apiStatus.messages)) {
          apiStatus.messages.forEach((message) => {
            that.createNotification(message.title, message);
          });
        }
        this.emitProgress('api-status', 'done', 'Fetching application configuration', undefined, `Status: ${apiStatus.status}`);
        that.emit(ReactoryApiEventNames.onApiStatusUpdate, { ...apiStatus, offline: false });      
        return apiStatus;
      } else {
        this.emitProgress('api-status', 'error', 'Fetching application configuration', `API status: ${apiStatus.status || 'unknown'}`);
        if ($options.forceLogout !== false) {
          that.logout(false);
          that.setUser(anonUser);
          that.emit(ReactoryApiEventNames.onApiStatusUpdate, { ...apiStatus, status: 'API OFFLINE', offline: true });
        }
      }
    } catch (clientError) {
      this.emitProgress('api-status', 'error', 'Fetching application configuration', clientError instanceof Error ? clientError.message : String(clientError));
      if (clientError.name === 'ApolloError') {
        const {
          networkError,
          graphQLErrors,
          protocolErrors,
        } = clientError as ApolloError;
        
        if (networkError && (networkError as ServerError).statusCode === undefined) {
          that.error(`Network Error: ${networkError.message}`, { networkError, options });          
          throw networkError;
        }

        if (networkError && (networkError as ServerError).statusCode === 401) {
          that.log('Session expired (401 on status), logging out with session_expired reason');
          await that.logout(false, 'session_expired');
          that.setUser(anonUser);
          return anonUser;          
        }

        if (graphQLErrors && graphQLErrors.length > 0) {
          graphQLErrors.forEach((gqlError) => {
            that.error(`GraphQL Error: ${gqlError.message}`, gqlError);
          });
        }

        if (protocolErrors && protocolErrors.length > 0) {
          protocolErrors.forEach((protocolError) => {
            that.error(`Protocol Error: ${protocolError.message}`, protocolError);
          });
        }
      } else {
        that.error(`${clientError?.name || 'Unspecified'} Error occurred while fetching the API status: ${clientError.message}`, { clientError });
        that.error(`Error occurred while fetching the API status: ${clientError?.message}`, { clientError });
        throw clientError;
      }
      return currentStatus;
    }    
  }

  validateToken(token: string) {
    this.setAuthToken(token);
    this.status();
  }

  resetPassword({ password, confirmPassword }) {
    const that = this;
    return new Promise((resolve, reject) => {
      const setPasswordMutation = that.mutations.Users.setPassword;
      return that.client.mutate({
        mutation: setPasswordMutation,
        variables: {
          input: {
            password,
            confirmPassword,
            authToken: that.getAuthToken()
          }
        }
      }).then((result) => {
        if (result.data) {
          resolve(result.data);
        } else {
          reject(new Error('No Data'));
        }
      }).catch((passwordUpdateError) => {
        that.log(`Error occurred while executing the query ${passwordUpdateError.message}`, { passwordUpdateError });
        reject(passwordUpdateError);
      });
    });
  }


  public injectResource(resource: Reactory.Forms.IReactoryFormResource): void {
    let Loader: Reactory.Forms.ReactoryResourceLoader 
      = this.componentRegister["core.ReactoryResourceLoader@1.0.0"]?.component as Reactory.Forms.ReactoryResourceLoader;
    
    if (resource.loader) {
      Loader = this.getComponent<Reactory.Forms.ReactoryResourceLoader>(resource.loader);
      if (!Loader) { 
        this.error(`Resource expect custom loader: ${resource.loader} not found`, { resource });
        throw new Error(`Resource expect custom loader: ${resource.loader} not found`);
      }
    }

    if (Loader) {
      // @ts-ignore
      void Loader({ resource, reactory: this });
    }   
  };

  public injectPlugin(plugin: Reactory.Platform.IReactoryApplicationPlugin): void { 
    try {
      let Loader: Reactory.Forms.ReactoryResourceLoader 
        = this.componentRegister["core.ReactoryPluginLoader@1.0.0"]?.component as Reactory.Forms.ReactoryResourceLoader;

      if (plugin.loader) { 
        Loader = this.getComponent<Reactory.Forms.ReactoryResourceLoader>(plugin.loader);
        if (!Loader) { 
          const errorMessage = `Plugin expects custom loader: ${plugin.loader} not found`;
          this.error(errorMessage, { plugin });
          this.emit(ReactoryApiEventNames.onPluginError, {
            plugin,
            error: errorMessage,
            timestamp: new Date().toISOString(),
          });
          return;
        }
      }

      if (Loader) {
        // @ts-ignore
        void Loader({ plugin, reactory: this });
      } else {
        const errorMessage = `No plugin loader available for plugin: ${plugin.name || plugin.id}`;
        this.warning(errorMessage, { plugin });
        this.emit(ReactoryApiEventNames.onPluginError, {
          plugin,
          error: errorMessage,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      const errorMessage = `Unexpected error injecting plugin "${plugin.name || plugin.id}": ${err instanceof Error ? err.message : String(err)}`;
      this.error(errorMessage, { plugin, err });
      this.emit(ReactoryApiEventNames.onPluginError, {
        plugin,
        error: errorMessage,
        timestamp: new Date().toISOString(),
      });
    }
  }

  private async loadPlugins() {
    // Plugin scripts install themselves against window.reactory.api as soon as
    // they run. The app publishes this instance there only after init()
    // completes, then refreshes the status, which brings us back here.
    if (typeof window !== 'undefined' && window.reactory && window.reactory.api !== this) {
      this.debug('Plugins wait until the API is published on window.reactory.api');
      return;
    }
    if (this.$user && this.$user.plugins && this.$user.plugins.length > 0) {
      this.emitProgress('plugins', 'active', 'Loading plugins', undefined, `${this.$user.plugins.length} plugin(s) to load`);
      const failedPlugins: Array<{ plugin: Reactory.Platform.IReactoryApplicationPlugin; error: string }> = [];

      for (const plugin of this.$user.plugins) {
        const {
          enabled = true,
          roles,
        } = plugin;
        if (roles && roles.length > 0) {
          if (this.hasRole(roles) === false) { 
            continue;
          }
        }
        if (enabled === true) {
          try {
            this.injectPlugin(plugin);
          } catch (err) {
            const errorMessage = `Failed to load plugin "${plugin.name || plugin.id}": ${err instanceof Error ? err.message : String(err)}`;
            this.error(errorMessage, { plugin, err });
            failedPlugins.push({ plugin, error: errorMessage });
          }
        }
      }

      if (failedPlugins.length > 0) {
        this.warning(
          `${failedPlugins.length} plugin(s) failed to load: ${failedPlugins.map(f => f.plugin.name || f.plugin.id).join(', ')}`,
          { failedPlugins }
        );
        this.emit(ReactoryApiEventNames.onShowNotification, {
          title: `${failedPlugins.length} plugin(s) failed to load`,
          type: 'warning',
          config: {
            message: failedPlugins.map(f => f.error).join('\n'),
            duration: 8000,
          },
        });
      }
      const loaded = this.$user.plugins.length - failedPlugins.length;
      this.emitProgress('plugins', failedPlugins.length > 0 ? 'done' : 'done', 'Loading plugins', undefined, `${loaded}/${this.$user.plugins.length} plugin(s) loaded`);
    } else {
      this.emitProgress('plugins', 'done', 'Loading plugins', undefined, 'No plugins to load');
    }
  }

  setViewContext(context = {}) {
    const newContext = { ...this.getViewContext(), ...context };
    localStorage.setItem(storageKeys.viewContext, JSON.stringify(newContext));
  }

  getViewContext() {
    return JSON.parse(localStorage.getItem(storageKeys.viewContext) || '{}');
  }

  setDevelopmentMode(mode: boolean = false) {
    this.$development_mode = mode;
    localForage.setItem(storageKeys.developmentMode, mode).then();
  }

  isDevelopmentMode(): boolean {
    return this.$development_mode === true;
  }

  static propTypes = {
    client: PropTypes.instanceOf(ApolloClient).isRequired
  };
}

export default ReactoryApi;
