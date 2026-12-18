import React from 'react';
import {
  Badge,
  Collapse,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from '@mui/material';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { hasIcon, NavigationIcon, withItemSx } from './appearance';
import { useNavigationBadges } from './badges';
import { NavigationItem, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

const TOUCH_TARGET = 48;

interface NavigationListProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
  onFollow: () => void;
  depth?: number;
}

const NavigationRow: React.FC<Omit<NavigationListProps, 'items'> & { item: NavigationItem }> = ({
  reactory,
  item,
  onFollow,
  depth = 0,
}) => {
  const [isExpanded, setExpanded] = React.useState(item.isActive);
  const badges = useNavigationBadges();
  const itemProps = useItemProps(reactory);

  const hasChildren = item.items.length > 0;
  const togglesOnly = hasChildren && item.link.kind === 'none';
  const toggle = () => setExpanded((expanded) => !expanded);
  const ToggleIcon = isExpanded ? ExpandLessIcon : ExpandMoreIcon;

  return (
    <>
      <ListItem
        disablePadding
        secondaryAction={hasChildren && !togglesOnly ? (
          <IconButton edge="end" aria-label={item.title} aria-expanded={isExpanded} onClick={toggle}>
            <ToggleIcon />
          </IconButton>
        ) : undefined}
      >
        <ListItemButton
          selected={item.isActive}
          sx={withItemSx({ minHeight: TOUCH_TARGET, pl: 2 + depth * 2 }, item)}
          {...(togglesOnly
            ? { onClick: toggle, 'aria-expanded': isExpanded }
            : itemProps(item, onFollow))}
        >
          {hasIcon(item) && (
            <ListItemIcon sx={{ minWidth: 40 }}>
              <Badge badgeContent={badges[item.path]} color="primary"><NavigationIcon item={item} /></Badge>
            </ListItemIcon>
          )}
          <ListItemText primary={item.title} />
          {togglesOnly && <ToggleIcon />}
        </ListItemButton>
      </ListItem>
      {hasChildren && (
        <Collapse in={isExpanded} unmountOnExit component="li">
          <NavigationList reactory={reactory} items={item.items} onFollow={onFollow} depth={depth + 1} />
        </Collapse>
      )}
    </>
  );
};

/** Vertical navigation for drawers, with nested entries that fold open. */
export const NavigationList: React.FC<NavigationListProps> = ({ reactory, items, onFollow, depth = 0 }) => (
  <List disablePadding>
    {items.map((item) => (
      <NavigationRow key={item.id} reactory={reactory} item={item} onFollow={onFollow} depth={depth} />
    ))}
  </List>
);
