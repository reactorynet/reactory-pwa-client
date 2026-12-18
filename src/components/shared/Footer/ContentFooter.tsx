import React from 'react';
import { Box, Divider, Typography } from '@mui/material';
import { translateMenuTitle } from '../header/menuTitle';
import { withItemSx } from '../navigation/appearance';
import { Brand } from '../navigation/Brand';
import { navigationLabel } from '../navigation/labels';
import { NavigationLayoutProps } from '../navigation/types';
import { useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';
import { FooterLink, LegalLine, SocialLinks, toColumns } from './FooterLinks';
import { FooterSurface } from './FooterSurface';

export interface ContentFooterProps extends NavigationLayoutProps {
  /** A sentence or two under the brand. Plain text or a translation key. */
  description?: string;
  /** Replaces the generated copyright notice. */
  copyright?: string;
}

/** Footer for marketing sites, blogs and documentation: brand, link columns, social and legal links. */
export const ContentFooter: React.FC<ContentFooterProps> = ({
  reactory: injected,
  logo,
  title,
  homePath,
  targets,
  maxWidth,
  sx,
  description,
  copyright,
}) => {
  const reactory = useNavigationReactory(injected);
  const menus = useNavigationMenus(reactory, targets);
  const columns = toColumns(menus('footer'));

  return (
    <FooterSurface maxWidth={maxWidth} sx={sx}>
      <Box
        sx={{
          display: 'grid',
          gap: 4,
          py: 5,
          gridTemplateColumns: { xs: '1fr', md: 'minmax(220px, 1fr) 2fr' },
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1.5 }}>
          <Brand reactory={reactory} logo={logo} title={title} homePath={homePath} />
          {description && (
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 360 }}>
              {translateMenuTitle(reactory, description)}
            </Typography>
          )}
          <SocialLinks reactory={reactory} items={menus('social')} />
        </Box>
        {columns.length > 0 && (
          <Box
            component="nav"
            aria-label={navigationLabel(reactory, 'footer-navigation')}
            sx={{ display: 'grid', gap: 3, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}
          >
            {columns.map((column) => (
              <Box key={column.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
                {column.heading && (
                  <Typography variant="subtitle2" sx={withItemSx(undefined, column.heading)}>{column.heading.title}</Typography>
                )}
                {column.links.map((item) => <FooterLink key={item.id} reactory={reactory} item={item} />)}
              </Box>
            ))}
          </Box>
        )}
      </Box>
      <Divider />
      <LegalLine reactory={reactory} items={menus('legal')} title={title} copyright={copyright} />
    </FooterSurface>
  );
};

export default ContentFooter;
