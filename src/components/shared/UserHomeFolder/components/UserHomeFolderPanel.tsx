import React from 'react';
import { Box, Paper } from '@mui/material';

interface UserHomeFolderPanelProps {
  open: boolean;
  children: React.ReactNode;
}

const SLIDE = 'transform 0.3s ease-in-out';

/**
 * Slides over its host. Closed, the panel waits just past the host's right
 * edge; the clip layer keeps it there, because a host that does not clip it
 * (the workflow designer) is otherwise widened by a full panel width, and a
 * sideways scroll or focus brings the closed panel into view. It is hidden
 * once the slide-out ends, so its controls are not reachable while closed.
 */
const UserHomeFolderPanel: React.FC<UserHomeFolderPanelProps> = ({ open, children }) => (
  <Box
    sx={{
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      overflow: 'hidden',
      pointerEvents: 'none',
      zIndex: 2,
    }}
  >
    <Paper
      elevation={3}
      sx={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        transform: open ? 'translateX(0)' : 'translateX(100%)',
        visibility: open ? 'visible' : 'hidden',
        transition: open ? `${SLIDE}, visibility 0s` : `${SLIDE}, visibility 0s linear 0.3s`,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        pointerEvents: 'auto',
        backdropFilter: 'blur(10px) saturate(120%)',
      }}
    >
      {children}
    </Paper>
  </Box>
);

export default UserHomeFolderPanel;
