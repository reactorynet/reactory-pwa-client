import React from 'react';
import { Box, Icon, IconButton, Link, Typography } from '@mui/material';
import FacebookIcon from '@mui/icons-material/Facebook';
import GitHubIcon from '@mui/icons-material/GitHub';
import InstagramIcon from '@mui/icons-material/Instagram';
import LinkedInIcon from '@mui/icons-material/LinkedIn';
import PinterestIcon from '@mui/icons-material/Pinterest';
import RedditIcon from '@mui/icons-material/Reddit';
import TelegramIcon from '@mui/icons-material/Telegram';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import XIcon from '@mui/icons-material/X';
import YouTubeIcon from '@mui/icons-material/YouTube';
import { NavigationIcon, withItemSx } from '../navigation/appearance';
import { brandName } from '../navigation/Brand';
import { navigationLabel } from '../navigation/labels';
import { NavigationItem, NavigationReactory } from '../navigation/types';
import { useItemProps } from '../navigation/useNavigation';

/** Brand marks, which the Material icon font does not contain. */
const SOCIAL_ICONS: Record<string, React.ElementType> = {
  facebook: FacebookIcon,
  github: GitHubIcon,
  instagram: InstagramIcon,
  linkedin: LinkedInIcon,
  pinterest: PinterestIcon,
  reddit: RedditIcon,
  telegram: TelegramIcon,
  twitter: XIcon,
  whatsapp: WhatsAppIcon,
  x: XIcon,
  youtube: YouTubeIcon,
};

interface FooterLinksProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
}

export const FooterLink: React.FC<{ reactory: NavigationReactory; item: NavigationItem }> = ({ reactory, item }) => {
  const itemProps = useItemProps(reactory, 'button');
  const sx = withItemSx(undefined, item);
  return item.link.kind === 'none' ? (
    <Typography variant="body2" color="text.secondary" sx={sx}>{item.title}</Typography>
  ) : (
    <Link variant="body2" color="text.secondary" underline="hover" align="left" sx={sx} {...itemProps(item)}>
      {item.title}
    </Link>
  );
};

export const SocialLinks: React.FC<FooterLinksProps> = ({ reactory, items }) => {
  const itemProps = useItemProps(reactory);
  if (items.length === 0) return null;

  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', ml: -1 }}>
      {items.map((item) => {
        const SocialIcon = SOCIAL_ICONS[(item.icon || '').toLowerCase()];
        let icon = <Icon>{item.icon || 'link'}</Icon>;
        if (item.image) icon = <NavigationIcon item={item} />;
        else if (SocialIcon) icon = <SocialIcon />;
        return (
          <IconButton key={item.id} color="inherit" aria-label={item.title} sx={withItemSx(undefined, item)} {...itemProps(item)}>
            {icon}
          </IconButton>
        );
      })}
    </Box>
  );
};

/** Copyright notice with the legal links beside it. */
export const LegalLine: React.FC<FooterLinksProps & { title?: string; copyright?: string }> = ({
  reactory,
  items,
  title,
  copyright,
}) => {
  const notice = copyright
    || `© ${new Date().getFullYear()} ${brandName(reactory, title)}. ${navigationLabel(reactory, 'rights-reserved')}.`;

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        py: 2,
      }}
    >
      <Typography variant="body2" color="text.secondary">{notice}</Typography>
      {items.length > 0 && (
        <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 2, rowGap: 1 }}>
          {items.map((item) => <FooterLink key={item.id} reactory={reactory} item={item} />)}
        </Box>
      )}
    </Box>
  );
};

/** A titled list of links. Entries without children are gathered in one untitled column. */
export interface FooterColumn {
  id: string;
  heading: NavigationItem | null;
  links: NavigationItem[];
}

export const toColumns = (items: NavigationItem[]): FooterColumn[] => {
  const loose = items.filter((item) => item.items.length === 0);
  const titled = items
    .filter((item) => item.items.length > 0)
    .map((item) => ({ id: item.id, heading: item, links: item.items }));
  return loose.length > 0 ? [...titled, { id: 'loose', heading: null, links: loose }] : titled;
};
