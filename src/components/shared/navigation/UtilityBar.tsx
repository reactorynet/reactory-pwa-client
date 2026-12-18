import React from 'react';
import { Box, Container, Link, Typography } from '@mui/material';
import { translateMenuTitle } from '../header/menuTitle';
import { withItemSx } from './appearance';
import { NavigationItem, NavigationLayoutProps, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

export interface UtilityBarProps extends Pick<NavigationLayoutProps, 'maxWidth'> {
  reactory: NavigationReactory;
  items: NavigationItem[];
  /** Plain text or a translation key. */
  announcement?: string;
}

/** Thin strip above a header: a message on the left, secondary links on the right. */
export const UtilityBar: React.FC<UtilityBarProps> = ({ reactory, items, announcement, maxWidth = 'xl' }) => {
  const itemProps = useItemProps(reactory, 'button');
  if (items.length === 0 && !announcement) return null;

  return (
    <Box
      sx={{
        // On a small screen the links move into the drawer; without a message
        // the strip would be empty there.
        display: announcement ? 'block' : { xs: 'none', md: 'block' },
        bgcolor: 'primary.main',
        color: 'primary.contrastText',
      }}
    >
      <Container
        maxWidth={maxWidth}
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: { xs: 'center', md: 'space-between' },
          gap: 2,
          minHeight: 32,
        }}
      >
        <Typography variant="caption" sx={{ textAlign: { xs: 'center', md: 'left' } }}>
          {translateMenuTitle(reactory, announcement)}
        </Typography>
        <Box sx={{ display: { xs: 'none', md: 'flex' }, gap: 2 }}>
          {items.map((item) => (
            <Link
              key={item.id}
              variant="caption"
              color="inherit"
              underline="hover"
              sx={withItemSx(undefined, item)}
              {...itemProps(item)}
            >
              {item.title}
            </Link>
          ))}
        </Box>
      </Container>
    </Box>
  );
};
