import React from 'react';
import { Box, Divider, Drawer, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { navigationLabel } from './labels';
import { NavigationList } from './NavigationList';
import { NavigationItem, NavigationReactory } from './types';

export interface NavigationDrawerProps {
  reactory: NavigationReactory;
  open: boolean;
  onClose: () => void;
  /** `left` for a menu button, `bottom` for a sheet above bottom navigation. */
  anchor?: 'left' | 'bottom';
  heading?: React.ReactNode;
  /** Groups of entries, separated by a line. Empty groups are skipped. */
  groups: NavigationItem[][];
  controls?: React.ReactNode;
  children?: React.ReactNode;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  reactory,
  open,
  onClose,
  anchor = 'left',
  heading,
  groups,
  controls,
  children,
}) => (
  <Drawer
    anchor={anchor}
    open={open}
    onClose={onClose}
    slotProps={{
      paper: {
        sx: anchor === 'left'
          ? { width: 'min(320px, 88vw)' }
          : { maxHeight: '80vh', borderTopLeftRadius: 16, borderTopRightRadius: 16 },
      },
    }}
  >
    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 56, pl: 2, pr: 1, gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>{heading}</Box>
      <IconButton aria-label={navigationLabel(reactory, 'close-menu')} onClick={onClose}>
        <CloseIcon />
      </IconButton>
    </Box>
    <Divider />
    {children && <Box sx={{ px: 2, py: 1.5 }}>{children}</Box>}
    <Box
      component="nav"
      aria-label={navigationLabel(reactory, 'main-navigation')}
      sx={{ flex: 1, overflowY: 'auto' }}
    >
      {groups.filter((group) => group.length > 0).map((group, index) => (
        <React.Fragment key={group[0].id}>
          {index > 0 && <Divider />}
          <NavigationList reactory={reactory} items={group} onFollow={onClose} />
        </React.Fragment>
      ))}
    </Box>
    {controls && (
      <Box sx={{ display: 'flex', borderTop: 1, borderColor: 'divider', px: 1, pb: 'env(safe-area-inset-bottom)' }}>
        {controls}
      </Box>
    )}
  </Drawer>
);
