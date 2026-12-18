import React from 'react';
import { Box, Button, Divider, Link, ListItemIcon, Menu, MenuItem, Popover, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { hasIcon, NavigationIcon, withItemSx } from './appearance';
import { navigationLabel } from './labels';
import { NavigationItem, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

const triggerStyle = (isActive: boolean) => ({
  whiteSpace: 'nowrap',
  borderRadius: 0,
  borderBottom: 2,
  borderColor: isActive ? 'primary.main' : 'transparent',
  fontWeight: isActive ? 600 : 400,
  textTransform: 'none',
  py: 1.25,
});

/**
 * The item itself as the first entry of its own panel. Opening the panel takes
 * the place of following the link, so the link has to be offered inside, unless
 * an entry already leads there.
 */
const parentEntry = (item: NavigationItem): NavigationItem | null => {
  const isRepeated = item.items.some((child) => child.path === item.path);
  return item.link.kind === 'none' || isRepeated ? null : item;
};

interface PanelProps {
  reactory: NavigationReactory;
  item: NavigationItem;
  id: string;
  anchor: HTMLElement | null;
  onClose: () => void;
}

const DropdownPanel: React.FC<PanelProps> = ({ reactory, item, id, anchor, onClose }) => {
  const itemProps = useItemProps(reactory);
  const parent = parentEntry(item);

  return (
    <Menu
      id={id}
      open={anchor !== null}
      anchorEl={anchor}
      onClose={onClose}
      disableScrollLock
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
    >
      {parent && (
        <MenuItem {...itemProps(parent, onClose)} sx={{ fontWeight: 600 }}>{parent.title}</MenuItem>
      )}
      {parent && <Divider />}
      {item.items.map((child) => (
        <MenuItem key={child.id} selected={child.isActive} sx={withItemSx(undefined, child)} {...itemProps(child, onClose)}>
          {hasIcon(child) && <ListItemIcon><NavigationIcon item={child} /></ListItemIcon>}
          {child.title}
        </MenuItem>
      ))}
    </Menu>
  );
};

/** Used when entries have entries of their own: each becomes a titled column. */
const ColumnsPanel: React.FC<PanelProps> = ({ reactory, item, id, anchor, onClose }) => {
  const itemProps = useItemProps(reactory, 'button');
  const parent = parentEntry(item);
  const columns = item.items.filter((child) => child.items.length > 0);
  const loose = item.items.filter((child) => child.items.length === 0);

  const renderLinks = (links: NavigationItem[]) => links.map((link) => (
    <Link
      key={link.id}
      variant="body2"
      underline="hover"
      align="left"
      color={link.isActive ? 'primary' : 'text.secondary'}
      sx={withItemSx(undefined, link)}
      {...itemProps(link, onClose)}
    >
      {link.title}
    </Link>
  ));

  return (
    <Popover
      id={id}
      open={anchor !== null}
      anchorEl={anchor}
      onClose={onClose}
      disableScrollLock
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
    >
      <Box component="nav" aria-label={item.title} sx={{ p: 3 }}>
        {parent && (
          <Link variant="subtitle1" underline="hover" color="text.primary" {...itemProps(parent, onClose)}>
            {parent.title}
          </Link>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 4, mt: parent ? 2 : 0 }}>
          {columns.map((column) => (
            <Box key={column.id} sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 140 }}>
              {column.link.kind === 'none' ? (
                <Typography variant="subtitle2" sx={withItemSx(undefined, column)}>{column.title}</Typography>
              ) : (
                <Link
                  variant="subtitle2"
                  underline="hover"
                  color="text.primary"
                  sx={withItemSx(undefined, column)}
                  {...itemProps(column, onClose)}
                >
                  {column.title}
                </Link>
              )}
              {renderLinks(column.items)}
            </Box>
          ))}
          {loose.length > 0 && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 140 }}>
              {renderLinks(loose)}
            </Box>
          )}
        </Box>
      </Box>
    </Popover>
  );
};

const PanelTrigger: React.FC<{ reactory: NavigationReactory; item: NavigationItem }> = ({ reactory, item }) => {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const panelId = React.useId();
  const hasColumns = item.items.some((child) => child.items.length > 0);
  const Panel = hasColumns ? ColumnsPanel : DropdownPanel;

  return (
    <>
      <Button
        variant="text"
        color="inherit"
        aria-haspopup={hasColumns ? 'dialog' : 'menu'}
        aria-expanded={anchor !== null}
        aria-controls={anchor ? panelId : undefined}
        endIcon={<ExpandMoreIcon />}
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={withItemSx(triggerStyle(item.isActive), item)}
      >
        {item.title}
      </Button>
      <Panel
        reactory={reactory}
        item={item}
        id={panelId}
        anchor={anchor}
        onClose={() => setAnchor(null)}
      />
    </>
  );
};

export interface PrimaryNavigationProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
  /** Entries past this number are collected under "More". */
  maxItems?: number;
  justify?: 'flex-start' | 'center';
}

/** Horizontal navigation with a dropdown or a column panel for nested entries. */
export const PrimaryNavigation: React.FC<PrimaryNavigationProps> = ({
  reactory,
  items,
  maxItems = 7,
  justify = 'flex-start',
}) => {
  const itemProps = useItemProps(reactory);
  if (items.length === 0) return null;

  const visible = items.length > maxItems ? items.slice(0, maxItems - 1) : items;
  const overflow = items.slice(visible.length);
  const entries: NavigationItem[] = overflow.length === 0 ? visible : [...visible, {
    id: 'more',
    title: navigationLabel(reactory, 'more'),
    icon: null,
    image: null,
    sx: [],
    link: { kind: 'none' },
    path: '',
    isActive: overflow.some((item) => item.isActive),
    items: overflow,
  }];

  return (
    <Box component="nav" aria-label={navigationLabel(reactory, 'main-navigation')} sx={{ minWidth: 0 }}>
      <Box
        component="ul"
        sx={{ display: 'flex', justifyContent: justify, gap: 0.5, m: 0, p: 0, listStyle: 'none' }}
      >
        {entries.map((item) => (
          <li key={item.id}>
            {item.items.length > 0 ? (
              <PanelTrigger reactory={reactory} item={item} />
            ) : (
              <Button variant="text" color="inherit" sx={withItemSx(triggerStyle(item.isActive), item)} {...itemProps(item)}>
                {item.title}
              </Button>
            )}
          </li>
        ))}
      </Box>
    </Box>
  );
};
