import React from 'react';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import ProviderConfigDialog, { ProviderConfigDialogProps, safeVerificationUrl } from '../ProviderConfigDialog';
import { mockMaterial } from '../../__tests__/mockMaterial';
import { createMockReactorySDK, MockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';
import type {
  Provider,
  ProviderAuthStatus,
  ProviderSignInChallenge,
  ProviderSignInResult,
  ProviderTestResult,
  SaveProviderAuthInput,
} from '../../hooks/useProviders';

type ChildrenProps = { children?: React.ReactNode };

const RadioContext = React.createContext<{ value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void } | null>(null);

// The two buttons stand in for MUI's backdrop click and Escape key.
const MockDialog = ({
  open,
  children,
  onClose,
}: ChildrenProps & { open: boolean; onClose?: (event: unknown, reason: string) => void }) =>
  open ? (
    <div role="dialog">
      <button type="button" onClick={() => onClose?.({}, 'backdropClick')}>mock-backdrop</button>
      <button type="button" onClick={() => onClose?.({}, 'escapeKeyDown')}>mock-escape</button>
      {children}
    </div>
  ) : null;

const MockCheckbox = ({
  checked,
  onChange,
}: {
  checked?: boolean;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) => <input type="checkbox" checked={checked} onChange={onChange} />;

const MockTextField = ({
  label,
  value,
  onChange,
  placeholder,
  helperText,
  type,
  required,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  placeholder?: string;
  helperText?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
}) => (
  <div>
    <input
      aria-label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      type={type}
      required={required}
      disabled={disabled}
    />
    {helperText && <p>{helperText}</p>}
  </div>
);

const MockButton = ({
  children,
  onClick,
  disabled,
  href,
  target,
  rel,
}: ChildrenProps & { onClick?: () => void; disabled?: boolean; href?: string; target?: string; rel?: string }) =>
  href ? (
    <a href={href} target={target} rel={rel}>{children}</a>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled}>{children}</button>
  );

const MockRadioGroup = ({
  value,
  onChange,
  children,
}: ChildrenProps & { value: string; onChange: (e: React.ChangeEvent<HTMLInputElement>) => void }) => (
  <div role="radiogroup">
    <RadioContext.Provider value={{ value, onChange }}>{children}</RadioContext.Provider>
  </div>
);

const MockRadio = ({ value, disabled }: { value?: string; disabled?: boolean }) => {
  const group = React.useContext(RadioContext);
  return (
    <input
      type="radio"
      value={value}
      disabled={disabled}
      checked={group?.value === value}
      onChange={(e) => group?.onChange(e)}
    />
  );
};

const MockFormControlLabel = ({
  control,
  label,
  value,
  disabled,
}: {
  control: React.ReactElement<{ value?: string; disabled?: boolean }>;
  label: string;
  value?: string;
  disabled?: boolean;
}) => (
  <label>
    {React.cloneElement(control, value === undefined ? {} : { value, disabled })}
    {label}
  </label>
);

const Material = {
  ...mockMaterial,
  MaterialCore: {
    ...mockMaterial.MaterialCore,
    Dialog: MockDialog,
    TextField: MockTextField,
    Button: MockButton,
    RadioGroup: MockRadioGroup,
    Radio: MockRadio,
    FormControlLabel: MockFormControlLabel,
    Checkbox: MockCheckbox,
    FormControl: ({ children }: ChildrenProps) => <fieldset>{children}</fieldset>,
    FormLabel: ({ children, id }: ChildrenProps & { id?: string }) => <legend id={id}>{children}</legend>,
  },
} as unknown as Reactory.Client.Web.IMaterialModule;

const il8n = {
  t: (_key: string, options: Record<string, unknown> = {}) =>
    String(options.defaultValue ?? '').replace(/\{\{(\w+)\}\}/g, (_match, name: string) => String(options[name] ?? '')),
};

type MockSDKWithRoles = MockReactorySDK & { hasRole: jest.Mock<boolean, [string[]]> };

/**
 * `isAdmin` adds ADMIN. Every test user holds AI_ALLOW_PROVIDER_USER_KEY (may keep their own
 * key) unless `canKeepOwnKey` is false: the "without the role" tests below cover that.
 */
const makeSdk = (isAdmin: boolean, canKeepOwnKey = true): MockSDKWithRoles => ({
  ...createMockReactorySDK(),
  hasRole: jest.fn((roles: string[]) =>
    (isAdmin && roles.includes('ADMIN')) || (canKeepOwnKey && roles.includes('AI_ALLOW_PROVIDER_USER_KEY'))
  ),
});

const asSdk = (sdk: MockSDKWithRoles) => sdk as unknown as Reactory.Client.ReactorySDK;

const makeReactory = (isAdmin: boolean, canKeepOwnKey = true) => asSdk(makeSdk(isAdmin, canKeepOwnKey));

const apiKeyProvider: Provider = {
  id: 'openai',
  name: 'OpenAI',
  endpointUrl: 'https://gateway.example.com/v1',
  models: [],
  defaultModel: 'model-a',
  status: { available: true },
  capabilities: [],
  authMethod: 'API_KEY',
  credentialFields: [
    { name: 'apiKey', label: 'API Key', secret: true, required: true, placeholder: null, description: null },
    {
      name: 'endpoint',
      label: 'Endpoint URL',
      secret: false,
      required: false,
      placeholder: 'https://gateway.example.com/v1',
      description: 'Override the provider endpoint',
    },
    { name: 'deploymentName', label: 'Deployment Name', secret: false, required: true, placeholder: 'my-deployment' },
  ],
};

const oauthProvider: Provider = {
  id: 'gateway',
  name: 'Gateway',
  models: [],
  defaultModel: 'model-b',
  status: { available: true },
  capabilities: [],
  authMethod: 'OAUTH_DEVICE',
  oauth: { issuer: 'https://gateway.example.com', clientId: 'client', scopes: ['openid', 'offline_access'] },
  credentialFields: [],
};

const noneProvider: Provider = {
  id: 'local',
  name: 'Local',
  models: [],
  defaultModel: 'model-c',
  status: { available: true },
  capabilities: [],
  authMethod: 'NONE',
  credentialFields: [],
};

const awsProvider: Provider = {
  id: 'bedrock-eu',
  name: 'Amazon Bedrock (EU)',
  models: [],
  defaultModel: 'eu.amazon.nova-micro-v1:0',
  status: { available: true },
  capabilities: [],
  authMethod: 'AWS_SIGV4',
  credentialFields: [],
};

const storedStatus: ProviderAuthStatus = {
  provider: 'openai',
  configured: true,
  isDefault: true,
  isAppDefault: false,
  endpoint: 'https://gateway.example.com/legacy',
  maskedKeyHint: 'sk-…1234',
  storedSecretFields: ['apiKey'],
  fieldValues: { endpoint: 'https://gateway.example.com/custom' },
};

const signedInStatus: ProviderAuthStatus = {
  provider: 'gateway',
  configured: true,
  isDefault: true,
  isAppDefault: false,
  authMethod: 'OAUTH_DEVICE',
  signedIn: true,
  signedInAs: 'user@example.com',
};

const challenge: ProviderSignInChallenge = {
  providerId: 'gateway',
  userCode: 'WDJB-MJHT',
  verificationUri: 'https://gateway.example.com/device',
  verificationUriComplete: 'https://gateway.example.com/device?user_code=WDJB-MJHT',
  expiresAt: '2030-01-01T00:10:00.000Z',
  intervalSeconds: 5,
};

const renderDialog = (overrides: Partial<ProviderConfigDialogProps> = {}) => {
  const props: ProviderConfigDialogProps = {
    open: true,
    provider: apiKeyProvider,
    authStatus: undefined,
    chatSessionId: 'chat-1',
    onClose: jest.fn(),
    onSave: jest.fn<Promise<void>, [SaveProviderAuthInput]>().mockResolvedValue(undefined),
    onSaveSession: jest.fn(),
    onRevert: jest.fn().mockResolvedValue(undefined),
    onSignInStart: jest.fn<Promise<ProviderSignInChallenge>, [string]>().mockResolvedValue(challenge),
    onSignInPoll: jest.fn<Promise<ProviderSignInResult>, [string]>().mockResolvedValue({ state: 'PENDING' }),
    onSignOut: jest.fn().mockResolvedValue(true),
    onTest: jest.fn<Promise<ProviderTestResult>, [string, string | undefined]>(),
    Material,
    il8n,
    reactory: makeReactory(false),
    ...overrides,
  };
  const utils = render(<ProviderConfigDialog {...props} />);
  return { ...utils, props };
};

const saveButton = () => screen.getByRole('button', { name: 'Save' });

describe('ProviderConfigDialog', () => {
  describe('API_KEY providers', () => {
    it('renders inputs from credentialFields with their placeholders and descriptions', () => {
      renderDialog();
      expect(screen.getByLabelText('API Key')).toHaveAttribute('type', 'password');
      expect(screen.getByLabelText('Endpoint URL')).toHaveAttribute('placeholder', 'https://gateway.example.com/v1');
      expect(screen.getByText('Override the provider endpoint')).toBeInTheDocument();
      expect(screen.getByLabelText('Deployment Name')).toHaveAttribute('placeholder', 'my-deployment');
      expect(screen.queryByLabelText('Organization')).not.toBeInTheDocument();
    });

    it('requires a key when none is stored', () => {
      renderDialog();
      fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      expect(saveButton()).toBeDisabled();
      fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-new-key-123456' } });
      expect(saveButton()).toBeEnabled();
    });

    it('enables Save with a blank key when one is stored, and omits the key from the save', async () => {
      const { props } = renderDialog({ authStatus: storedStatus });
      expect(screen.getByText('Stored: sk-…1234. Leave blank to keep it.')).toBeInTheDocument();
      expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://gateway.example.com/custom');

      expect(saveButton()).toBeDisabled();
      fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      expect(saveButton()).toBeEnabled();

      await act(async () => {
        fireEvent.click(saveButton());
      });
      expect(props.onSave).toHaveBeenCalledWith({
        providerId: 'openai',
        credentials: { endpoint: 'https://gateway.example.com/custom', deploymentName: 'dep' },
        setAsAccountDefault: true,
        setAsAppDefault: false,
      });
      expect(props.onClose).toHaveBeenCalled();
    });

    it('falls back to a key and endpoint when the server sends no credential fields', () => {
      renderDialog({ provider: { ...apiKeyProvider, credentialFields: [] } });
      expect(screen.getByLabelText('API Key')).toBeInTheDocument();
      expect(screen.getByLabelText('Endpoint URL')).toHaveAttribute('placeholder', 'https://gateway.example.com/v1');
    });

    it('shows a save error inline and stays open', async () => {
      const onSave = jest.fn().mockRejectedValue(new Error('Invalid key'));
      const sdk = makeSdk(false);
      const { props } = renderDialog({ onSave, authStatus: storedStatus, reactory: asSdk(sdk) });
      fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      await act(async () => {
        fireEvent.click(saveButton());
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Invalid key');
      expect(props.onClose).not.toHaveBeenCalled();
      expect(sdk.logCalls).toEqual([
        expect.objectContaining({ level: 'error', params: { message: 'Invalid key' } }),
      ]);
    });

    it('reverts to defaults and closes', async () => {
      const { props } = renderDialog({ authStatus: storedStatus });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Revert to defaults' }));
      });
      expect(props.onRevert).toHaveBeenCalledWith('openai');
      expect(props.onClose).toHaveBeenCalled();
    });

    it('shows a revert error inline and stays open', async () => {
      const onRevert = jest.fn().mockRejectedValue(new Error('Revert failed'));
      const { props } = renderDialog({ authStatus: storedStatus, onRevert });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Revert to defaults' }));
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Revert failed');
      expect(props.onClose).not.toHaveBeenCalled();
    });

    it('disables Revert to defaults when nothing is configured', () => {
      renderDialog();
      expect(screen.getByRole('button', { name: 'Revert to defaults' })).toBeDisabled();
    });

    describe('closing', () => {
      it('ignores a backdrop click while there are unsaved changes', () => {
        const { props } = renderDialog();
        fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-typed' } });
        fireEvent.click(screen.getByRole('button', { name: 'mock-backdrop' }));
        expect(props.onClose).not.toHaveBeenCalled();
        expect(screen.getByLabelText('API Key')).toHaveValue('sk-typed');
      });

      it('closes on a backdrop click when nothing changed', () => {
        const { props } = renderDialog();
        fireEvent.click(screen.getByRole('button', { name: 'mock-backdrop' }));
        expect(props.onClose).toHaveBeenCalledTimes(1);
      });

      it('still closes on Escape and Cancel with unsaved changes', () => {
        const { props } = renderDialog();
        fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-typed' } });
        fireEvent.click(screen.getByRole('button', { name: 'mock-escape' }));
        fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(props.onClose).toHaveBeenCalledTimes(2);
      });
    });

    describe('auth status that arrives after the dialog opens', () => {
      it('seeds the stored values once it arrives', () => {
        const { props, rerender } = renderDialog();
        expect(screen.getByLabelText('Endpoint URL')).toHaveValue('');
        rerender(<ProviderConfigDialog {...props} authStatus={storedStatus} />);
        expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://gateway.example.com/custom');
      });

      it('does not overwrite what the user typed', () => {
        const { props, rerender } = renderDialog();
        fireEvent.change(screen.getByLabelText('Endpoint URL'), { target: { value: 'https://typed.example.com' } });
        rerender(<ProviderConfigDialog {...props} authStatus={storedStatus} />);
        expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://typed.example.com');
      });

      it('does not reseed on a later refetch', () => {
        const { props, rerender } = renderDialog({ authStatus: storedStatus });
        rerender(
          <ProviderConfigDialog
            {...props}
            authStatus={{ ...storedStatus, fieldValues: { endpoint: 'https://refetched.example.com' } }}
          />
        );
        expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://gateway.example.com/custom');
      });
    });

    describe('default provider', () => {
      const typeRequired = () => {
        fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-new' } });
        fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      };
      const defaultBox = () => screen.getByLabelText('Use as my default provider');

      it('makes a first save the default when the user has none', async () => {
        const { props } = renderDialog();
        expect(defaultBox()).toBeChecked();
        typeRequired();
        await act(async () => {
          fireEvent.click(saveButton());
        });
        expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ setAsAccountDefault: true }));
      });

      it('does not take over another provider\'s default unless ticked', async () => {
        const { props } = renderDialog({ hasOtherAccountDefault: true });
        expect(defaultBox()).not.toBeChecked();
        typeRequired();
        await act(async () => {
          fireEvent.click(saveButton());
        });
        expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ setAsAccountDefault: false }));
      });

      it('keeps a configured provider\'s current flag and lets the user change it', async () => {
        const { props } = renderDialog({ authStatus: { ...storedStatus, isDefault: false }, hasOtherAccountDefault: true });
        expect(defaultBox()).not.toBeChecked();
        fireEvent.click(defaultBox());
        fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
        await act(async () => {
          fireEvent.click(saveButton());
        });
        expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ setAsAccountDefault: true }));
      });

      it('is not offered for this chat only', () => {
        renderDialog();
        fireEvent.click(screen.getByLabelText('This chat only (stored in this browser)'));
        expect(screen.queryByLabelText('Use as my default provider')).not.toBeInTheDocument();
      });
    });

    it('prefills non-secret fields from fieldValues so Save is enabled straight away', () => {
      renderDialog({
        authStatus: { ...storedStatus, fieldValues: { endpoint: 'https://gateway.example.com/custom', deploymentName: 'dep-stored' } },
      });
      expect(screen.getByLabelText('Deployment Name')).toHaveValue('dep-stored');
      expect(saveButton()).toBeEnabled();
    });

    it('falls back to the endpoint on the auth status when fieldValues is missing', () => {
      renderDialog({ authStatus: { ...storedStatus, fieldValues: null } });
      expect(screen.getByLabelText('Endpoint URL')).toHaveValue('https://gateway.example.com/legacy');
    });

    describe('stored secrets other than the API key', () => {
      const providerWithSecret: Provider = {
        ...apiKeyProvider,
        credentialFields: [
          { name: 'apiKey', label: 'API Key', secret: true, required: true },
          { name: 'clientSecret', label: 'Client Secret', secret: true, required: true },
        ],
      };

      it('requires the secret when it is not in storedSecretFields, even if the provider is configured', () => {
        renderDialog({ provider: providerWithSecret, authStatus: storedStatus });
        expect(saveButton()).toBeDisabled();
        expect(screen.queryByText('A value is stored. Leave blank to keep it.')).not.toBeInTheDocument();
      });

      it('keeps the secret when it is in storedSecretFields', () => {
        renderDialog({
          provider: providerWithSecret,
          authStatus: { ...storedStatus, storedSecretFields: ['apiKey', 'clientSecret'] },
        });
        expect(screen.getByText('A value is stored. Leave blank to keep it.')).toBeInTheDocument();
        expect(saveButton()).toBeEnabled();
      });
    });

    describe('Test connection', () => {
      it('tests the saved credentials while the form is unchanged', async () => {
        const onTest = jest.fn().mockResolvedValue({ success: true, latencyMs: 80, message: 'ok' });
        renderDialog({ authStatus: storedStatus, onTest });
        expect(screen.getByText('Tests the saved credentials.')).toBeInTheDocument();
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
        });
        expect(onTest).toHaveBeenCalledWith('openai', 'model-a');
        expect(screen.getByRole('alert')).toHaveTextContent('Connected (80 ms)');
      });

      it('is disabled while there are unsaved changes', () => {
        renderDialog({ authStatus: storedStatus });
        const endpoint = screen.getByLabelText('Endpoint URL');
        fireEvent.change(endpoint, { target: { value: 'https://gateway.example.com/other' } });
        expect(screen.getByRole('button', { name: 'Test connection' })).toBeDisabled();
        expect(screen.getByText('Tests the saved credentials. Save your changes first.')).toBeInTheDocument();

        fireEvent.change(endpoint, { target: { value: 'https://gateway.example.com/custom' } });
        expect(screen.getByRole('button', { name: 'Test connection' })).toBeEnabled();
      });
    });
  });

  describe('Applies to', () => {
    it('offers this chat and my account, defaulting to my account, for non-admins', () => {
      renderDialog();
      expect(screen.getByText('Applies to')).toBeInTheDocument();
      expect(screen.getByLabelText('This chat only (stored in this browser)')).not.toBeChecked();
      expect(screen.getByLabelText('My account')).toBeChecked();
      expect(screen.queryByLabelText('Everyone in this app')).not.toBeInTheDocument();
    });

    it('offers everyone in this app to admins and saves it as the app default', async () => {
      const { props } = renderDialog({ reactory: makeReactory(true) });
      fireEvent.click(screen.getByLabelText('Everyone in this app'));
      fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-new-key-123456' } });
      fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      await act(async () => {
        fireEvent.click(saveButton());
      });
      expect(props.onSave).toHaveBeenCalledWith(
        expect.objectContaining({ setAsAccountDefault: true, setAsAppDefault: true })
      );
    });

    it('disables this chat only without a chat session', () => {
      renderDialog({ chatSessionId: undefined });
      expect(screen.getByLabelText('This chat only (stored in this browser)')).toBeDisabled();
    });

    describe('without AI_ALLOW_PROVIDER_USER_KEY', () => {
      it('hides my account, defaults to this chat only and explains how to keep a key', () => {
        renderDialog({ reactory: makeReactory(false, false) });
        expect(screen.queryByLabelText('My account')).not.toBeInTheDocument();
        expect(screen.getByLabelText('This chat only (stored in this browser)')).toBeChecked();
        expect(screen.queryByText('Use as my default provider')).not.toBeInTheDocument();
        expect(screen.getByText(/ask an administrator for the AI_ALLOW_PROVIDER_USER_KEY role/)).toBeInTheDocument();
      });

      it('says when the app key is in use', () => {
        renderDialog({
          reactory: makeReactory(false, false),
          authStatus: { provider: 'openai', configured: false, isDefault: false, isAppDefault: true },
        });
        expect(screen.getByText(/uses the key an administrator set for this app/)).toBeInTheDocument();
      });

      it('still lets an admin set the app key from the chat', async () => {
        const { props } = renderDialog({ reactory: makeReactory(true, false) });
        expect(screen.queryByLabelText('My account')).not.toBeInTheDocument();
        fireEvent.click(screen.getByLabelText('Everyone in this app'));
        fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-app-key-123456' } });
        fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
        await act(async () => {
          fireEvent.click(saveButton());
        });
        expect(props.onSave).toHaveBeenCalledWith(expect.objectContaining({ setAsAppDefault: true }));
      });

      it('cannot save anywhere without a chat session or admin rights', () => {
        renderDialog({ reactory: makeReactory(false, false), chatSessionId: undefined });
        fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-some-key-123456' } });
        fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
        expect(saveButton()).toBeDisabled();
      });
    });

    describe('app mode (admin provider screen)', () => {
      const appStatus = {
        provider: 'openai',
        configured: true,
        isDefault: false,
        isAppDefault: true,
        maskedKeyHint: 'sk-…7890',
        storedSecretFields: ['apiKey'],
        fieldValues: { deploymentName: 'gpt-4o-dep' },
      };

      it('offers no scope choice, explains the app key, and saves through onSaveApp only', async () => {
        const onSaveApp = jest.fn().mockResolvedValue(undefined);
        const { props } = renderDialog({ mode: 'app', onSaveApp, authStatus: appStatus, reactory: makeReactory(true, false) });
        expect(screen.queryByText('Applies to')).not.toBeInTheDocument();
        expect(screen.getByText(/used by everyone in this app who has no key of their own/)).toBeInTheDocument();
        expect(screen.getByText('Stored: sk-…7890. Leave blank to keep it.')).toBeInTheDocument();
        expect(screen.getByLabelText('Deployment Name')).toHaveValue('gpt-4o-dep');

        await act(async () => {
          fireEvent.click(saveButton());
        });
        // The stored key is left out (kept on the server); a blank endpoint is sent to clear it.
        expect(onSaveApp).toHaveBeenCalledWith('openai', { deploymentName: 'gpt-4o-dep', endpoint: '' });
        expect(props.onSave).not.toHaveBeenCalled();
      });

      it('removes the app key through onRemoveApp', async () => {
        const onRemoveApp = jest.fn().mockResolvedValue(undefined);
        const { props } = renderDialog({ mode: 'app', onSaveApp: jest.fn(), onRemoveApp, authStatus: appStatus, reactory: makeReactory(true) });
        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Remove app key' }));
        });
        expect(onRemoveApp).toHaveBeenCalledWith('openai');
        expect(props.onRevert).not.toHaveBeenCalled();
      });
    });

    it('saves this chat only to the browser, requires a typed key, and disables fields an override cannot carry', () => {
      const { props } = renderDialog({
        authStatus: storedStatus,
        provider: {
          ...apiKeyProvider,
          credentialFields: [
            ...(apiKeyProvider.credentialFields ?? []),
            { name: 'region', label: 'Region', secret: false, required: false },
          ],
        },
      });
      fireEvent.click(screen.getByLabelText('This chat only (stored in this browser)'));
      fireEvent.change(screen.getByLabelText('Deployment Name'), { target: { value: 'dep' } });
      expect(screen.getByLabelText('Region')).toBeDisabled();
      expect(screen.getByText('Not available for this chat only.')).toBeInTheDocument();
      expect(saveButton()).toBeDisabled();

      fireEvent.change(screen.getByLabelText('API Key'), { target: { value: 'sk-session-key' } });
      fireEvent.click(saveButton());
      expect(props.onSave).not.toHaveBeenCalled();
      expect(props.onSaveSession).toHaveBeenCalledWith('chat-1', {
        apiKey: 'sk-session-key',
        endpoint: 'https://gateway.example.com/custom',
        deploymentName: 'dep',
      });
    });

    it('disables this chat only when a required field cannot be part of an override', () => {
      renderDialog({
        provider: {
          ...apiKeyProvider,
          credentialFields: [
            ...(apiKeyProvider.credentialFields ?? []),
            { name: 'region', label: 'Region', secret: false, required: true },
          ],
        },
      });
      expect(screen.getByLabelText('This chat only (stored in this browser)')).toBeDisabled();
    });

    it('is hidden for OAuth device and no-credential providers, even for admins', () => {
      const { unmount } = renderDialog({ provider: oauthProvider, reactory: makeReactory(true) });
      expect(screen.queryByText('Applies to')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Everyone in this app')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('This chat only (stored in this browser)')).not.toBeInTheDocument();
      expect(screen.getByText(/applies to your account only/)).toBeInTheDocument();
      unmount();

      renderDialog({ provider: noneProvider, reactory: makeReactory(true) });
      expect(screen.queryByText('Applies to')).not.toBeInTheDocument();
    });
  });

  describe('OAUTH_DEVICE providers', () => {
    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const advance = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    it('starts sign-in and shows the user code and a new-tab sign-in link', async () => {
      const { props } = renderDialog({ provider: oauthProvider });
      expect(screen.queryByLabelText('API Key')).not.toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      expect(props.onSignInStart).toHaveBeenCalledWith('gateway');
      expect(screen.getByText('WDJB-MJHT')).toBeInTheDocument();
      const link = screen.getByRole('link', { name: 'Open sign-in page' });
      expect(link).toHaveAttribute('href', challenge.verificationUriComplete);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    });

    it('links to verificationUri when no complete URI is given', async () => {
      renderDialog({
        provider: oauthProvider,
        onSignInStart: jest.fn().mockResolvedValue({ ...challenge, verificationUriComplete: null }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      expect(screen.getByRole('link', { name: 'Open sign-in page' })).toHaveAttribute('href', challenge.verificationUri);
    });

    it('polls through PENDING and SLOW_DOWN, then shows the account at COMPLETE and stops', async () => {
      const onSignInPoll = jest
        .fn<Promise<ProviderSignInResult>, [string]>()
        .mockResolvedValueOnce({ state: 'PENDING' })
        .mockResolvedValueOnce({ state: 'SLOW_DOWN' })
        .mockResolvedValueOnce({
          state: 'COMPLETE',
          auth: {
            provider: 'gateway',
            configured: true,
            isDefault: true,
            isAppDefault: false,
            signedIn: true,
            signedInAs: 'user@example.com',
          },
        });
      renderDialog({ provider: oauthProvider, onSignInPoll });

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      await advance(5000);
      await advance(5000);
      expect(onSignInPoll).toHaveBeenCalledTimes(2);
      await advance(5000);
      expect(onSignInPoll).toHaveBeenCalledTimes(2);
      await advance(5000);
      expect(onSignInPoll).toHaveBeenCalledTimes(3);

      expect(screen.getByText('Signed in as user@example.com')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Test connection' })).toBeInTheDocument();

      await advance(60000);
      expect(onSignInPoll).toHaveBeenCalledTimes(3);
    });

    it('shows the failure message when the sign-in is denied', async () => {
      renderDialog({
        provider: oauthProvider,
        onSignInPoll: jest.fn().mockResolvedValue({ state: 'DENIED', message: 'Access was denied' }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      await advance(5000);
      expect(screen.getByRole('alert')).toHaveTextContent('Access was denied');
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    });

    it('stops polling when the dialog closes', async () => {
      const { props, rerender } = renderDialog({ provider: oauthProvider });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      await advance(5000);
      expect(props.onSignInPoll).toHaveBeenCalledTimes(1);

      rerender(<ProviderConfigDialog {...props} open={false} />);
      await advance(60000);
      expect(props.onSignInPoll).toHaveBeenCalledTimes(1);
    });

    it('stops polling on unmount', async () => {
      const { props, unmount } = renderDialog({ provider: oauthProvider });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      unmount();
      await advance(60000);
      expect(props.onSignInPoll).not.toHaveBeenCalled();
    });

    it.each([
      ['EXPIRED', 'The sign-in code expired. Start again.'],
      ['DENIED', 'Sign-in was declined.'],
      ['ERROR', 'Sign-in failed.'],
    ] as const)('falls back to a local message when %s carries none', async (state, message) => {
      renderDialog({
        provider: oauthProvider,
        onSignInPoll: jest.fn().mockResolvedValue({ state, message: null }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      await advance(5000);
      expect(screen.getByRole('alert')).toHaveTextContent(message);
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
    });

    it('does not link to a sign-in page that is not https', async () => {
      renderDialog({
        provider: oauthProvider,
        onSignInStart: jest.fn().mockResolvedValue({
          ...challenge,
          verificationUriComplete: 'javascript:alert(1)',
          verificationUri: 'data:text/html,hi',
        }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      expect(screen.queryByRole('link', { name: 'Open sign-in page' })).not.toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent('not a secure https link');
      // The code is still shown, so the user can enter it on a page they trust.
      expect(screen.getByText('WDJB-MJHT')).toBeInTheDocument();
    });

    it('falls back to verificationUri when only the complete URI is unsafe', async () => {
      renderDialog({
        provider: oauthProvider,
        onSignInStart: jest.fn().mockResolvedValue({ ...challenge, verificationUriComplete: 'javascript:alert(1)' }),
      });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
      });
      expect(screen.getByRole('link', { name: 'Open sign-in page' })).toHaveAttribute('href', challenge.verificationUri);
    });

    it('shows a sign-out error inline and stays signed in', async () => {
      const onSignOut = jest.fn().mockRejectedValue(new Error('Revoke failed'));
      const onTest = jest.fn().mockResolvedValue({ success: true, latencyMs: 12 });
      renderDialog({ provider: oauthProvider, authStatus: signedInStatus, onSignOut, onTest });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
      });
      expect(screen.getByText('Connected (12 ms)')).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Revoke failed');
      expect(screen.getByText('Signed in as user@example.com')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Sign in' })).not.toBeInTheDocument();
      // A sign-out attempt clears the earlier test result, which may no longer hold.
      expect(screen.queryByText('Connected (12 ms)')).not.toBeInTheDocument();
    });

    it('shows a signed-in account and signs out', async () => {
      const { props, rerender } = renderDialog({ provider: oauthProvider, authStatus: signedInStatus });
      expect(screen.getByText('Signed in as user@example.com')).toBeInTheDocument();

      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      });
      expect(props.onSignOut).toHaveBeenCalledWith('gateway');

      rerender(<ProviderConfigDialog {...props} authStatus={{ ...signedInStatus, signedIn: false, signedInAs: null }} />);
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
      expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    });
  });

  describe('NONE providers', () => {
    it('explains that no credentials are needed and offers only Test connection and Close', () => {
      renderDialog({ provider: noneProvider });
      expect(screen.getByText('This provider does not need credentials.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Test connection' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    });
  });

  describe('AWS_SIGV4 providers', () => {
    it("says the server's AWS credentials are used and offers only Test connection and Close", async () => {
      const onTest = jest.fn().mockResolvedValue({ success: true, latencyMs: 80, message: 'ok' });
      renderDialog({ provider: awsProvider, onTest });
      expect(screen.getByText(/uses the server's AWS credentials/)).toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
      });
      expect(onTest).toHaveBeenCalledWith('bedrock-eu', 'eu.amazon.nova-micro-v1:0');
    });

    it('offers no sign-in when the server credentials do not come from AWS SSO', () => {
      renderDialog({
        provider: awsProvider,
        authStatus: { provider: 'bedrock-eu', configured: true, isDefault: false, isAppDefault: false, signInSupported: false },
        reactory: makeReactory(true),
      });
      expect(screen.queryByRole('button', { name: 'Sign in to AWS' })).not.toBeInTheDocument();
      expect(screen.queryByText(/AWS sign-in has ended/)).not.toBeInTheDocument();
    });

    describe('with an AWS SSO profile', () => {
      const awsStatus = (signedIn: boolean): ProviderAuthStatus => ({
        provider: 'bedrock-eu',
        authMethod: 'AWS_SIGV4',
        configured: true,
        isDefault: false,
        isAppDefault: false,
        signedIn,
        signInSupported: true,
      });
      const awsChallenge = { ...challenge, providerId: 'bedrock-eu', userCode: 'AWSC-ODE1' };

      beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2030-01-01T00:00:00.000Z'));
      });

      afterEach(() => {
        jest.useRealTimers();
      });

      it('lets an administrator sign the server in again, then says it is signed in', async () => {
        const onSignInPoll = jest
          .fn<Promise<ProviderSignInResult>, [string]>()
          .mockResolvedValueOnce({ state: 'COMPLETE', auth: { ...awsStatus(true) } });
        const { props } = renderDialog({
          provider: awsProvider,
          authStatus: awsStatus(false),
          reactory: makeReactory(true),
          onSignInStart: jest.fn().mockResolvedValue(awsChallenge),
          onSignInPoll,
        });
        expect(screen.getByText(/AWS sign-in has ended/)).toBeInTheDocument();

        await act(async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Sign in to AWS' }));
        });
        expect(props.onSignInStart).toHaveBeenCalledWith('bedrock-eu');
        expect(screen.getByText('AWSC-ODE1')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Open sign-in page' })).toHaveAttribute('href', awsChallenge.verificationUriComplete);

        await act(async () => {
          await jest.advanceTimersByTimeAsync(5000);
        });
        expect(onSignInPoll).toHaveBeenCalledWith('bedrock-eu');
        expect(screen.getByText('The server is signed in to AWS.')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Test connection' })).toBeInTheDocument();
      });

      it('tells a user who is not an administrator that an administrator has to sign in', () => {
        renderDialog({ provider: awsProvider, authStatus: awsStatus(false), reactory: makeReactory(false) });
        expect(screen.queryByRole('button', { name: 'Sign in to AWS' })).not.toBeInTheDocument();
        expect(screen.getByText(/An administrator has to sign in/)).toBeInTheDocument();
      });

      it('says the server is signed in when it is', () => {
        renderDialog({ provider: awsProvider, authStatus: awsStatus(true), reactory: makeReactory(true) });
        expect(screen.getByText('The server is signed in to AWS.')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Sign in to AWS' })).not.toBeInTheDocument();
      });
    });
  });

  describe('Test connection', () => {
    it('shows success with latency and passes the default model', async () => {
      const onTest = jest.fn().mockResolvedValue({ success: true, latencyMs: 241.6, message: 'ok' });
      renderDialog({ provider: noneProvider, onTest });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
      });
      expect(onTest).toHaveBeenCalledWith('local', 'model-c');
      expect(screen.getByRole('alert')).toHaveTextContent('Connected (242 ms)');
    });

    it('shows the server message when the test fails', async () => {
      const onTest = jest.fn().mockResolvedValue({ success: false, latencyMs: 12, message: 'Connection refused' });
      renderDialog({ provider: noneProvider, onTest });
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
      });
      expect(screen.getByRole('alert')).toHaveTextContent('Connection refused');
    });

    it('shows the error when the test request throws', async () => {
      const onTest = jest.fn().mockRejectedValue(new Error('Network error'));
      renderDialog({ provider: noneProvider, onTest });
      fireEvent.click(screen.getByRole('button', { name: 'Test connection' }));
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Network error'));
    });
  });
});

describe('safeVerificationUrl', () => {
  it.each([
    ['https://idp.example.com/activate?user_code=ABC', 'https://idp.example.com/activate?user_code=ABC'],
    ['http://idp.example.com/activate', null],
    ['javascript:alert(1)', null],
    ['data:text/html,hi', null],
    ['not a url', null],
    ['', null],
    [null, null],
  ])('maps %p to %p', (input, expected) => {
    expect(safeVerificationUrl(input)).toBe(expected);
  });
});
