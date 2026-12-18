import React from 'react';
import { Avatar, Box, Typography } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { NavigationLayoutProps, NavigationReactory } from './types';

export interface BrandProps extends Pick<NavigationLayoutProps, 'logo' | 'title' | 'homePath'> {
  reactory: NavigationReactory;
  size?: 'small' | 'medium';
}

export const brandName = (reactory: NavigationReactory, title?: string): string => {
  const name = title || reactory.$user?.applicationName || '';
  return name && reactory.i18n?.t ? reactory.i18n.t(name) : name;
};

export const Brand: React.FC<BrandProps> = ({ reactory, logo, title, homePath = '/', size = 'medium' }) => {
  const name = brandName(reactory, title);
  const height = size === 'small' ? 28 : 36;

  return (
    <Box
      component={RouterLink}
      to={homePath}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 1,
        minWidth: 0,
        color: 'inherit',
        textDecoration: 'none',
      }}
    >
      {logo ? (
        <Box component="img" src={logo} alt={name} sx={{ height, maxWidth: 200, objectFit: 'contain' }} />
      ) : (
        <>
          <Avatar
            aria-hidden
            variant="rounded"
            src={reactory.assets?.avatar}
            alt=""
            sx={{ width: height, height, fontSize: '1rem' }}
          >
            {name.charAt(0)}
          </Avatar>
          <Typography
            component="span"
            variant={size === 'small' ? 'subtitle1' : 'h6'}
            noWrap
            sx={{ fontWeight: 600, lineHeight: 1.2 }}
          >
            {name}
          </Typography>
        </>
      )}
    </Box>
  );
};
