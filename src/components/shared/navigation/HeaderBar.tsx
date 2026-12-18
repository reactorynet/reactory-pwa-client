import React from 'react';
import { AppBar, Container, IconButton } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { navigationLabel } from './labels';
import { PageScrollStyles } from './PageScrollStyles';
import { NavigationLayoutProps, NavigationReactory } from './types';

export interface HeaderBarProps extends Pick<NavigationLayoutProps, 'maxWidth' | 'sx'> {
  id: string;
  children: React.ReactNode;
}

/** Sticky bar shared by the site headers. */
export const HeaderBar: React.FC<HeaderBarProps> = ({ id, maxWidth = 'xl', sx, children }) => (
  <>
    <PageScrollStyles />
    <AppBar
      id={id}
      position="sticky"
      elevation={0}
      sx={[
        { bgcolor: 'background.paper', color: 'text.primary', borderBottom: 1, borderColor: 'divider' },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Container maxWidth={maxWidth}>{children}</Container>
    </AppBar>
  </>
);

export const MenuButton: React.FC<{ reactory: NavigationReactory; onClick: () => void }> = ({ reactory, onClick }) => (
  <IconButton
    edge="start"
    color="inherit"
    aria-label={navigationLabel(reactory, 'open-menu')}
    aria-haspopup="dialog"
    onClick={onClick}
  >
    <MenuIcon />
  </IconButton>
);
