import React from 'react';
import { Avatar, Button, IconButton, ListItemIcon, Menu, MenuItem, Tooltip } from '@mui/material';
import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { getAvatar } from '@reactory/client-core/components/util';
import { hasIcon, NavigationIcon, withItemSx } from './appearance';
import { navigationLabel } from './labels';
import { NavigationItem, NavigationReactory } from './types';
import { useItemProps } from './useNavigation';

export interface AccountMenuProps {
  reactory: NavigationReactory;
  items: NavigationItem[];
}

export const AccountMenu: React.FC<AccountMenuProps> = ({ reactory, items }) => {
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const menuId = React.useId();
  const itemProps = useItemProps(reactory);
  const close = () => setAnchor(null);

  if (items.length === 0) return null;

  const isAnonymous = reactory.isAnon?.() === true;
  if (isAnonymous && items.length === 1) {
    return (
      <Button variant="text" color="inherit" size="small" {...itemProps(items[0])} sx={withItemSx({ flexShrink: 0 }, items[0])}>
        {items[0].title}
      </Button>
    );
  }

  const profile = reactory.$user?.loggedIn?.user;
  const label = navigationLabel(reactory, 'account');

  return (
    <>
      <Tooltip title={label}>
        <IconButton
          color="inherit"
          aria-label={label}
          aria-haspopup="menu"
          aria-expanded={anchor !== null}
          aria-controls={anchor ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          {isAnonymous || !profile
            ? <AccountCircleIcon />
            : <Avatar src={getAvatar(profile)} alt="" sx={{ width: 28, height: 28 }} />}
        </IconButton>
      </Tooltip>
      <Menu
        id={menuId}
        open={anchor !== null}
        anchorEl={anchor}
        onClose={close}
        disableScrollLock
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        {items.map((item) => (
          <MenuItem key={item.id} selected={item.isActive} sx={withItemSx(undefined, item)} {...itemProps(item, close)}>
            {hasIcon(item) && <ListItemIcon><NavigationIcon item={item} /></ListItemIcon>}
            {item.title}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
};
