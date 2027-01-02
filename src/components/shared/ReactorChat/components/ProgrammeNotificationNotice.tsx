import React from 'react';
import {
  NOTIFICATION_MESSAGES as M,
  createNotificationTranslator,
  programmePackageLabel,
  programmePrNumber,
  shortMergeSha,
} from '../programmeNotifications';
import type { ProgrammeNotificationNotice as ProgrammeNotice } from '../programmeNotifications';

/**
 * Material icon ligature names. Not user-facing strings - the Material icon font
 * renders these glyph names verbatim, so they are never translated.
 */
const COMPLETED_ICON = 'task_alt';
const EXPLORER_ICON = 'account_tree';

interface ProgrammeNotificationNoticeProps {
  notice: ProgrammeNotice;
  /** Opens the programme explorer on this programme. */
  onOpenProgramme: (programmeId: string) => void;
  Material: any;
  il8n?: any;
}

/**
 * A completed work package, as the chat tells the reader about it.
 *
 * Deliberately NOT a conversation row: the server pushes the `notification`
 * streaming event out of band (the reconciler ticked long after the turn that
 * launched the programme ended), so it carries no tokens, owes no completion and
 * belongs to no message. It is drawn as a compact system notice — its own
 * surface, no bubble, no avatar — and reading it does not call the model.
 *
 * The durable record of the same completion is the Task the server raises in the
 * owner's task list; this notice only saves the reader a trip to it.
 */
const ProgrammeNotificationNotice: React.FC<ProgrammeNotificationNoticeProps> = ({
  notice,
  onOpenProgramme,
  Material,
  il8n,
}) => {
  const { Box, Typography, Button, Link, Icon } = Material.MaterialCore;
  const t = createNotificationTranslator(il8n);

  const prNumber = programmePrNumber(notice.prUrl);
  const prLabel = prNumber
    ? t(M.prLink.key, M.prLink.defaultValue, { num: prNumber })
    : notice.prUrl;
  const sha = shortMergeSha(notice.mergedSha);

  return (
    <Box
      role="status"
      data-testid="programme-notification"
      data-programme-id={notice.programmeId}
      data-package-id={notice.packageId}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        px: 1.5,
        py: 1,
        borderRadius: 1,
        border: '1px solid',
        borderColor: 'divider',
        backgroundColor: 'action.hover',
      }}
    >
      <Icon sx={{ fontSize: 18, color: 'success.main' }}>{COMPLETED_ICON}</Icon>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
          {t(M.packageCompleted.key, M.packageCompleted.defaultValue, {
            pkg: programmePackageLabel(notice),
          })}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="div">
          {notice.prUrl ? (
            <Link
              href={notice.prUrl}
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{ fontSize: 'inherit' }}
            >
              {prLabel}
            </Link>
          ) : null}
          {notice.prUrl && sha ? ' · ' : null}
          {sha ? t(M.merged.key, M.merged.defaultValue, { sha }) : null}
          {(notice.prUrl || sha) && notice.programmeName ? ' · ' : null}
          {notice.programmeName
            ? t(M.programme.key, M.programme.defaultValue, { name: notice.programmeName })
            : null}
        </Typography>
      </Box>
      <Button
        size="small"
        variant="outlined"
        startIcon={<Icon sx={{ fontSize: 16 }}>{EXPLORER_ICON}</Icon>}
        onClick={() => onOpenProgramme(notice.programmeId)}
        sx={{ textTransform: 'none', flexShrink: 0 }}
      >
        {t(M.openProgramme.key, M.openProgramme.defaultValue)}
      </Button>
    </Box>
  );
};

export default ProgrammeNotificationNotice;
