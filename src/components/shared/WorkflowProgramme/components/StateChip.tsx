/**
 * `StateChip` - one state, legible three ways.
 *
 * Colour alone is not enough: a `running` package and a `blocked` one can be
 * indistinguishable on a bad monitor or to a colour-blind reader. Every chip
 * therefore carries a **colour**, an **icon** and the **word** - and the header's
 * count chips come from this same component, so the palette cannot drift between
 * the node and the count.
 *
 * The icon component is chosen from a small static map rather than a dynamic
 * `MaterialIcons[name]` lookup: the map is checked by the compiler, and an
 * unknown icon name falls back to `help_outline` instead of throwing.
 */

import React from 'react';
import { alpha } from '@mui/material/styles';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import BoltIcon from '@mui/icons-material/Bolt';
import AutorenewIcon from '@mui/icons-material/Autorenew';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import CancelIcon from '@mui/icons-material/Cancel';
import BlockIcon from '@mui/icons-material/Block';
import PauseCircleOutlinedIcon from '@mui/icons-material/PauseCircleOutlined';
import StopCircleIcon from '@mui/icons-material/StopCircle';
import TaskAltIcon from '@mui/icons-material/TaskAlt';
import HelpOutlinedIcon from '@mui/icons-material/HelpOutlined';
import { packageStateStyle, programmeStateStyle } from '../states';
import type { Translate } from '../types';

const ICONS: Record<string, React.ComponentType<any>> = {
  radio_button_unchecked: RadioButtonUncheckedIcon,
  play_circle_outline: PlayCircleOutlinedIcon,
  bolt: BoltIcon,
  autorenew: AutorenewIcon,
  check_circle: CheckCircleIcon,
  error: ErrorIcon,
  cancel: CancelIcon,
  block: BlockIcon,
  pause_circle_outline: PauseCircleOutlinedIcon,
  stop_circle: StopCircleIcon,
  task_alt: TaskAltIcon,
  help_outline: HelpOutlinedIcon,
};

export interface StateChipProps {
  /** The state word from the server (`running`, `awaiting_merge`, `paused`, ...) */
  state: string;
  /** Package states use the reconciler palette; programme states the lifecycle one. */
  kind?: 'package' | 'programme';
  Material: Reactory.Client.Web.IMaterialModule;
  t: Translate;
  /** When given, the chip reads `<word> <count>` - the header's counts. */
  count?: number;
  /** Extra class/test hook. */
  testId?: string;
}

export const StateChip: React.FC<StateChipProps> = ({
  state,
  kind = 'package',
  Material,
  t,
  count,
  testId,
}) => {
  const style = kind === 'programme' ? programmeStateStyle(state) : packageStateStyle(state);
  const IconComponent = ICONS[style.iconName] ?? HelpOutlinedIcon;
  const { Chip } = Material.MaterialCore;
  const word = t(style.labelKey, style.defaultValue);
  const label = typeof count === 'number' ? `${word} ${count}` : word;

  return (
    <Chip
      size="small"
      data-testid={testId ?? `${kind}-state-${state}`}
      data-state={state}
      data-icon={style.iconName}
      data-label={word}
      icon={<IconComponent fontSize="small" aria-label={style.iconName} />}
      label={label}
      sx={{
        color: style.hex,
        borderColor: style.hex,
        bgcolor: alpha(style.hex, 0.12),
        fontWeight: 600,
        letterSpacing: 0.2,
      }}
    />
  );
};

export default StateChip;
