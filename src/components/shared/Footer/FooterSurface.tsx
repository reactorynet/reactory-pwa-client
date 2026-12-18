import React from 'react';
import { Box, Container } from '@mui/material';
import { PageScrollStyles } from '../navigation/PageScrollStyles';
import { NavigationLayoutProps } from '../navigation/types';

export interface FooterSurfaceProps extends Pick<NavigationLayoutProps, 'maxWidth' | 'sx'> {
  children: React.ReactNode;
}

/**
 * Footer at the end of the content, or at the bottom of the window when the
 * content is short. A sticky offset of one window height does both: it pushes the
 * footer as far down as its container allows.
 */
export const FooterSurface: React.FC<FooterSurfaceProps> = ({ maxWidth = 'xl', sx, children }) => (
  <>
    <PageScrollStyles />
    <Box
      component="footer"
      sx={[
        {
          position: 'sticky',
          top: '100dvh',
          bgcolor: 'background.default',
          color: 'text.primary',
          borderTop: 1,
          borderColor: 'divider',
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      <Container maxWidth={maxWidth}>{children}</Container>
    </Box>
  </>
);
