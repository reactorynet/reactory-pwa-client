import React from 'react';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  Chip,
  Divider,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { LanguageSelector } from '../LanguageSelector';
import { hasIcon, NavigationIcon, withItemSx } from '../navigation/appearance';
import { navigationLabel } from '../navigation/labels';
import { NavigationItem, NavigationLayoutProps, NavigationReactory } from '../navigation/types';
import { useItemProps, useNavigationMenus, useNavigationReactory } from '../navigation/useNavigation';
import { FooterColumn, FooterLink, LegalLine, SocialLinks, toColumns } from './FooterLinks';
import { FooterSurface } from './FooterSurface';

export interface PaymentMethod {
  label: string;
  /** Logo shown instead of the label. */
  image?: string;
}

export interface CommerceFooterProps extends NavigationLayoutProps {
  paymentMethods?: Array<PaymentMethod | string>;
  copyright?: string;
  showLanguageSelector?: boolean;
}

/** Promises such as free delivery, taken from the `footer-highlights` menu. */
const Highlights: React.FC<{ reactory: NavigationReactory; items: NavigationItem[] }> = ({ reactory, items }) => {
  const itemProps = useItemProps(reactory, 'button');
  if (items.length === 0) return null;

  return (
    <>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          py: 3,
          gridTemplateColumns: { xs: '1fr 1fr', md: `repeat(${Math.min(items.length, 4)}, 1fr)` },
        }}
      >
        {items.map((item) => (
          <Box
            key={item.id}
            {...itemProps(item)}
            sx={withItemSx({
              display: 'flex',
              alignItems: 'center',
              justifyContent: { xs: 'flex-start', md: 'center' },
              gap: 1.5,
              p: 0,
              border: 0,
              font: 'inherit',
              bgcolor: 'transparent',
              color: 'inherit',
              textAlign: 'left',
              textDecoration: 'none',
            }, item)}
          >
            {hasIcon(item) && <NavigationIcon item={item} color="primary" />}
            <Typography variant="body2" sx={{ fontWeight: 500 }}>{item.title}</Typography>
          </Box>
        ))}
      </Box>
      <Divider />
    </>
  );
};

const FoldedColumns: React.FC<{ reactory: NavigationReactory; columns: FooterColumn[] }> = ({ reactory, columns }) => (
  <>
    {columns.map((column) => (column.heading ? (
      <Accordion key={column.id} disableGutters square elevation={0} sx={{ bgcolor: 'transparent' }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={{ px: 0 }}>
          <Typography variant="subtitle2" sx={withItemSx(undefined, column.heading)}>{column.heading.title}</Typography>
        </AccordionSummary>
        <AccordionDetails sx={{ px: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1.5 }}>
          {column.links.map((item) => <FooterLink key={item.id} reactory={reactory} item={item} />)}
        </AccordionDetails>
      </Accordion>
    ) : (
      <Box key={column.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1.5, py: 1.5 }}>
        {column.links.map((item) => <FooterLink key={item.id} reactory={reactory} item={item} />)}
      </Box>
    )))}
  </>
);

const OpenColumns: React.FC<{ reactory: NavigationReactory; columns: FooterColumn[] }> = ({ reactory, columns }) => (
  <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))' }}>
    {columns.map((column) => (
      <Box key={column.id} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1 }}>
        {column.heading && (
          <Typography variant="subtitle2" sx={withItemSx(undefined, column.heading)}>{column.heading.title}</Typography>
        )}
        {column.links.map((item) => <FooterLink key={item.id} reactory={reactory} item={item} />)}
      </Box>
    ))}
  </Box>
);

const PaymentMethods: React.FC<{ reactory: NavigationReactory; methods: Array<PaymentMethod | string> }> = ({
  reactory,
  methods,
}) => (
  <Box
    component="ul"
    aria-label={navigationLabel(reactory, 'payment-methods')}
    sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1, m: 0, p: 0, listStyle: 'none' }}
  >
    {methods.map((method) => {
      const { label, image } = typeof method === 'string' ? { label: method, image: undefined } : method;
      return (
        <li key={label}>
          {image
            ? <Box component="img" src={image} alt={label} sx={{ height: 24, display: 'block' }} />
            : <Chip label={label} size="small" variant="outlined" />}
        </li>
      );
    })}
  </Box>
);

/**
 * Footer for a shop: service promises, help and company links, payment methods
 * and legal links. The link columns fold up on a small screen.
 */
export const CommerceFooter: React.FC<CommerceFooterProps> = ({
  reactory: injected,
  title,
  targets,
  maxWidth,
  sx,
  paymentMethods = [],
  copyright,
  showLanguageSelector = true,
}) => {
  const reactory = useNavigationReactory(injected);
  const menus = useNavigationMenus(reactory, targets);
  const isWide = useMediaQuery(useTheme().breakpoints.up('sm'));
  const columns = toColumns(menus('footer'));
  const Columns = isWide ? OpenColumns : FoldedColumns;

  return (
    <FooterSurface maxWidth={maxWidth} sx={sx}>
      <Highlights reactory={reactory} items={menus('highlights')} />
      {columns.length > 0 && (
        <>
          <Box
            component="nav"
            aria-label={navigationLabel(reactory, 'footer-navigation')}
            sx={{ py: { xs: 1, sm: 4 } }}
          >
            <Columns reactory={reactory} columns={columns} />
          </Box>
          <Divider />
        </>
      )}
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          pt: 2,
        }}
      >
        {paymentMethods.length > 0 && <PaymentMethods reactory={reactory} methods={paymentMethods} />}
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <SocialLinks reactory={reactory} items={menus('social')} />
          {showLanguageSelector && <LanguageSelector reactory={reactory as never} size="medium" />}
        </Box>
      </Box>
      <LegalLine reactory={reactory} items={menus('legal')} title={title} copyright={copyright} />
    </FooterSurface>
  );
};

export default CommerceFooter;
