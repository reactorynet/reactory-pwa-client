import React from 'react';
import { Icon, IconButton, Tooltip } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { ReactoryApiEventNames } from '@reactory/client-core/api/ApiEventNames';
import { navigationLabel } from './labels';
import { NavigationReactory } from './types';

const THEME_MODE_KEY = '$reactory$theme_mode';

export const ThemeToggle: React.FC<{ reactory: NavigationReactory }> = ({ reactory }) => {
  const { palette } = useTheme();
  const isDark = palette.mode === 'dark';
  const label = navigationLabel(reactory, isDark ? 'light-mode' : 'dark-mode');

  const toggle = () => {
    localStorage.setItem(THEME_MODE_KEY, isDark ? 'light' : 'dark');
    reactory.emit?.(ReactoryApiEventNames.onThemeChanged);
  };

  return (
    <Tooltip title={label}>
      <IconButton color="inherit" aria-label={label} onClick={toggle}>
        <Icon>{isDark ? 'light_mode' : 'dark_mode'}</Icon>
      </IconButton>
    </Tooltip>
  );
};
