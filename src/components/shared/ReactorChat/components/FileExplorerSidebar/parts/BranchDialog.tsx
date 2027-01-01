import React from 'react';
import {
  gitBranches,
  gitCheckout,
  gitCreateBranch,
  gitDeleteBranch,
  type GitBranch,
  type GitBranchList,
  type GitOperationOutcome,
} from '../graphql/workspaceGit';
import type { WorkspaceGitInfo, WorkspaceError } from '../hooks/useWorkspace';
import { gitErrorMessage, type GitErrorMessage, type GitNotice } from './GitOperationFeedback';

/**
 * The branch dialog: the local and remote branches of one repository, creating
 * a branch, switching to one, and deleting one (WP-10).
 *
 * What it is careful about:
 *
 *  - **`-d` versus `-D`.** A delete is `git branch -d` unless the user ticks
 *    force, which is `-D` — and the box says what that costs: a branch whose
 *    commits are not merged is refused by `-d` (`BRANCH_NOT_MERGED`), and
 *    forcing discards those commits.
 *  - **A remote delete is explained.** Deleting on the remote removes the
 *    branch for everyone, the remote side goes first, and the local branch of
 *    the same name is deleted too when it exists.
 *  - **One operation at a time.** While one runs the buttons are disabled, and
 *    the repository it answers with (`ReactoryGitOperationSuccess.git`) is
 *    handed to `onApplied` so the folder's badge follows.
 *  - **A refusal is a mapped sentence**, never git's own output; `AUTH_FAILED`
 *    offers "Configure git token…" — the credential lives in the wallet
 *    (WP-06/WP-08) and is never typed here.
 */

export interface BranchDialogProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  /** Absolute path of the open `.code-workspace` file. */
  workspace: string;
  /** The workspace folder — or a directory inside one — the repository holds. */
  folder: string;
  /** The folder's label on screen. */
  folderName?: string;
  /** Which part to open on: the create form, or the branch list for a delete. */
  intent?: 'create' | 'delete';
  onClose: () => void;
  /** The repository as an operation left it, so the badge updates on success. */
  onApplied?: (folder: string, git: WorkspaceGitInfo | null) => void;
  /** A completion for the explorer's snackbar. */
  onNotice?: (notice: GitNotice) => void;
  /** Open the git token configuration (WP-08). */
  onConfigureToken?: () => void;
}

interface PendingDelete {
  name: string;
  /** The remote to delete the branch on, when the row is a remote branch. */
  remote: string | null;
}

const BranchDialog: React.FC<BranchDialogProps> = ({
  reactory,
  il8n,
  Material,
  workspace,
  folder,
  folderName,
  intent = 'delete',
  onClose,
  onApplied,
  onNotice,
  onConfigureToken,
}) => {
  const {
    Box,
    Button,
    Checkbox,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Alert,
    FormControlLabel,
    List,
    ListItem,
    ListItemText,
    TextField,
    Typography,
  } = Material.MaterialCore;

  const translate = React.useCallback(
    (key: string, defaultValue: string) =>
      il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue,
    [il8n],
  );

  const [list, setList] = React.useState<GitBranchList | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<WorkspaceError | null>(null);
  const [nonce, setNonce] = React.useState(0);

  const [busy, setBusy] = React.useState(false);
  const [opError, setOpError] = React.useState<GitErrorMessage | null>(null);

  const [createOpen, setCreateOpen] = React.useState(intent === 'create');
  const [newName, setNewName] = React.useState('');
  const [startPoint, setStartPoint] = React.useState('');
  const [checkoutOnCreate, setCheckoutOnCreate] = React.useState(true);

  const [pendingDelete, setPendingDelete] = React.useState<PendingDelete | null>(null);
  const [forceDelete, setForceDelete] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      const outcome = await gitBranches(reactory, workspace, folder);
      if (cancelled) return;
      if (outcome.ok) {
        setList(outcome.branches);
        setLoadError(null);
      } else {
        setList(null);
        setLoadError(outcome.error);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [folder, nonce, reactory, workspace]);

  const runOp = React.useCallback(
    async (send: () => Promise<GitOperationOutcome>) => {
      if (busy) return;
      setBusy(true);
      setOpError(null);
      try {
        const outcome = await send();
        if (outcome.ok) {
          setPendingDelete(null);
          setForceDelete(false);
          setNewName('');
          setStartPoint('');
          onApplied?.(folder, outcome.git);
          onNotice?.({
            severity: 'success',
            message:
              outcome.message ||
              translate('reactor.client.fileExplorer.git.done', 'The git operation completed.'),
          });
          setNonce((current) => current + 1);
        } else {
          setOpError(gitErrorMessage(outcome.error.code, il8n));
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, folder, il8n, onApplied, onNotice, translate],
  );

  const handleCreate = React.useCallback(() => {
    const name = newName.trim();
    if (!name) return;
    void runOp(() =>
      gitCreateBranch(reactory, {
        workspace,
        folder,
        name,
        checkout: checkoutOnCreate,
        startPoint: startPoint.trim() || null,
      }),
    );
  }, [checkoutOnCreate, folder, newName, reactory, runOp, startPoint, workspace]);

  const handleCheckout = React.useCallback(
    (name: string) => {
      void runOp(() => gitCheckout(reactory, { workspace, folder, name }));
    },
    [folder, reactory, runOp, workspace],
  );

  const handleDelete = React.useCallback(() => {
    if (!pendingDelete) return;
    const { name, remote } = pendingDelete;
    void runOp(() =>
      gitDeleteBranch(reactory, {
        workspace,
        folder,
        name,
        remote,
        deleteRemote: !!remote,
        force: forceDelete,
      }),
    );
  }, [folder, forceDelete, pendingDelete, reactory, runOp, workspace]);

  const local: GitBranch[] = list?.local ?? [];
  const remote: GitBranch[] = list?.remote ?? [];
  const current = list?.current ?? null;

  const branchRow = (
    branch: GitBranch,
    options: { remote: boolean },
  ) => {
    const rowRemote = options.remote ? String(branch.remote ?? '') : null;
    const rowKey = options.remote
      ? `remote:${rowRemote}/${branch.name}`
      : `local:${branch.name}`;
    const rowId = options.remote ? `${rowRemote}-${branch.name}` : branch.name;
    const isCurrent = options.remote ? false : branch.isCurrent === true || branch.name === current;

    return (
      <ListItem
        key={rowKey}
        data-testid={`branch-row-${options.remote ? 'remote-' : ''}${rowId}`}
        data-current={isCurrent ? 'true' : 'false'}
        secondaryAction={
          <Box sx={{ display: 'flex', gap: 0.5 }}>
            {options.remote ? (
              <Button
                size="small"
                data-testid={`branch-create-from-${rowId}`}
                disabled={busy}
                onClick={() => {
                  setCreateOpen(true);
                  setNewName(branch.name);
                  setStartPoint(`${rowRemote}/${branch.name}`);
                }}
              >
                {translate('reactor.client.fileExplorer.git.useBranch', 'Start from this branch')}
              </Button>
            ) : (
              <Button
                size="small"
                data-testid={`branch-checkout-${rowId}`}
                disabled={busy || isCurrent}
                onClick={() => handleCheckout(branch.name)}
              >
                {translate('reactor.client.fileExplorer.git.checkout', 'Checkout')}
              </Button>
            )}
            <Button
              size="small"
              data-testid={`branch-delete-${options.remote ? 'remote-' : ''}${rowId}`}
              disabled={busy}
              onClick={() => {
                setForceDelete(false);
                setPendingDelete({ name: branch.name, remote: rowRemote });
              }}
            >
              {translate('reactor.client.fileExplorer.git.delete', 'Delete')}
            </Button>
          </Box>
        }
      >
        <ListItemText
          primary={options.remote ? `${rowRemote}/${branch.name}` : branch.name}
          secondary={
            isCurrent
              ? translate('reactor.client.fileExplorer.git.currentBranch', 'checked out')
              : undefined
          }
        />
      </ListItem>
    );
  };

  const pendingIsRemote = !!pendingDelete?.remote;

  const confirmation = pendingDelete ? (
    <Box
      data-testid="branch-confirm"
      sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, p: 1, mt: 1 }}
    >
      <Box data-testid="branch-confirm-text">
        <Typography variant="body2">
          {pendingIsRemote
          ? translate(
              'reactor.client.fileExplorer.git.confirmDeleteRemote',
              'Delete the remote branch? The remote side is deleted first, so a branch the remote does not have leaves both sides as they were. The local branch of the same name is deleted too when it exists, and everyone loses the branch.',
            )
          : translate(
              'reactor.client.fileExplorer.git.confirmDeleteLocal',
              'Delete this local branch? A branch whose commits are not merged is refused; force discards those commits.',
            )}
        </Typography>
      </Box>
      <FormControlLabel
        control={
          <Checkbox
            checked={forceDelete}
            disabled={busy}
            slotProps={{
              input: {
                'aria-label': translate(
                  'reactor.client.fileExplorer.git.forceDeleteLabel',
                  'Force delete (-D) — discards commits that are not merged',
                ),
              },
            }}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
              setForceDelete(!!event.target.checked)
            }
          />
        }
        label={translate(
          'reactor.client.fileExplorer.git.forceDeleteLabel',
          'Force delete (-D) — discards commits that are not merged',
        )}
      />
      <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
        <Button
          size="small"
          color="error"
          data-testid="branch-confirm-delete"
          disabled={busy}
          onClick={handleDelete}
        >
          {translate('reactor.client.fileExplorer.git.deleteBranchConfirm', 'Delete branch')}
        </Button>
        <Button
          size="small"
          data-testid="branch-confirm-cancel"
          disabled={busy}
          onClick={() => {
            setPendingDelete(null);
            setForceDelete(false);
          }}
        >
          {translate('reactor.client.fileExplorer.git.cancel', 'Cancel')}
        </Button>
      </Box>
    </Box>
  ) : null;

  return (
    <Dialog
      open
      onClose={busy ? undefined : onClose}
      maxWidth="sm"
      fullWidth
      data-testid="branch-dialog"
    >
      <DialogTitle>
        {folderName
          ? `${translate('reactor.client.fileExplorer.git.branchesOf', 'Branches')} — ${folderName}`
          : translate('reactor.client.fileExplorer.git.branches', 'Branches')}
      </DialogTitle>
      <DialogContent dividers>
        {loading && (
          <Box data-testid="branch-loading" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CircularProgress size={16} />
            <Typography variant="caption">
              {translate('reactor.client.fileExplorer.git.loadingBranches', 'Reading branches…')}
            </Typography>
          </Box>
        )}

        {loadError && (
          <Alert severity="error" data-testid="branch-load-error">
            {gitErrorMessage(loadError.code, il8n).message}
          </Alert>
        )}

        {!loading && !loadError && (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              {current
                ? `${translate('reactor.client.fileExplorer.git.current', 'Checked out')}: ${current}`
                : translate(
                    'reactor.client.fileExplorer.git.detachedCurrent',
                    'HEAD is detached — no branch is checked out.',
                  )}
            </Typography>

            <List data-testid="branch-local-list" dense>
              {local.map((branch) => branchRow(branch, { remote: false }))}
            </List>

            <Typography variant="subtitle2" sx={{ mt: 1 }}>
              {translate('reactor.client.fileExplorer.git.remoteBranches', 'Remote branches')}
            </Typography>
            <List data-testid="branch-remote-list" dense>
              {remote.length > 0 ? (
                remote.map((branch) => branchRow(branch, { remote: true }))
              ) : (
                <Box data-testid="branch-remote-empty">
                  <Typography variant="caption" color="text.secondary">
                    {translate(
                      'reactor.client.fileExplorer.git.noRemoteBranches',
                      'This repository has no remote branches.',
                    )}
                  </Typography>
                </Box>
              )}
            </List>
          </>
        )}

        <Box sx={{ mt: 1.5 }}>
          {createOpen ? (
            <Box data-testid="branch-create-form">
              <TextField
                label={translate('reactor.client.fileExplorer.git.newBranchName', 'New branch name')}
                value={newName}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setNewName(event.target.value)
                }
                size="small"
                fullWidth
              />
              <TextField
                label={translate(
                  'reactor.client.fileExplorer.git.startPoint',
                  'Start point (commit or branch, optional)',
                )}
                value={startPoint}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setStartPoint(event.target.value)
                }
                size="small"
                fullWidth
              />
              <FormControlLabel
                control={
                  <Checkbox
                    checked={checkoutOnCreate}
                    disabled={busy}
                    slotProps={{
                      input: {
                        'aria-label': translate(
                          'reactor.client.fileExplorer.git.checkoutAfterCreate',
                          'Checkout after creating',
                        ),
                      },
                    }}
                    onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                      setCheckoutOnCreate(!!event.target.checked)
                    }
                  />
                }
                label={translate(
                  'reactor.client.fileExplorer.git.checkoutAfterCreate',
                  'Checkout after creating',
                )}
              />
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  size="small"
                  variant="contained"
                  data-testid="branch-create"
                  disabled={busy || newName.trim().length === 0}
                  onClick={handleCreate}
                >
                  {translate('reactor.client.fileExplorer.git.createBranch', 'Create branch')}
                </Button>
                <Button
                  size="small"
                  data-testid="branch-create-cancel"
                  disabled={busy}
                  onClick={() => setCreateOpen(false)}
                >
                  {translate('reactor.client.fileExplorer.git.cancel', 'Cancel')}
                </Button>
              </Box>
            </Box>
          ) : (
            <Button
              size="small"
              data-testid="branch-new"
              disabled={busy}
              onClick={() => setCreateOpen(true)}
            >
              {translate('reactor.client.fileExplorer.git.newBranch', 'New branch…')}
            </Button>
          )}
        </Box>

        {confirmation}

        {opError && (
          <Box data-testid="branch-error" data-code={opError.code} sx={{ mt: 1 }}>
            <Alert severity="error" data-code={opError.code}>
              {opError.message}
            </Alert>
            {opError.needsToken && onConfigureToken && (
              <Button
                size="small"
                data-testid="branch-configure-token"
                onClick={() => {
                  onClose();
                  onConfigureToken();
                }}
              >
                {translate(
                  'reactor.client.fileExplorer.git.configureToken',
                  'Configure git token…',
                )}
              </Button>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button size="small" data-testid="branch-close" disabled={busy} onClick={onClose}>
          {translate('reactor.client.fileExplorer.git.close', 'Close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default BranchDialog;
