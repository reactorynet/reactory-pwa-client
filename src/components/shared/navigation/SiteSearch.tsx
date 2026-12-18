import React from 'react';
import { Box, IconButton, InputBase } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useLocation, useNavigate } from 'react-router-dom';
import { navigationLabel } from './labels';
import { NavigationReactory } from './types';

export interface SiteSearchProps {
  reactory: NavigationReactory;
  searchPath: string;
  searchParam?: string;
  onSearch?: () => void;
}

export const SiteSearch: React.FC<SiteSearchProps> = ({
  reactory,
  searchPath,
  searchParam = 'q',
  onSearch,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [resultsPath, fixedParams] = searchPath.split('?');
  const activeQuery = location.pathname === resultsPath
    ? new URLSearchParams(location.search).get(searchParam) || ''
    : '';
  const [text, setText] = React.useState(activeQuery);
  const label = navigationLabel(reactory, 'search');

  React.useEffect(() => setText(activeQuery), [activeQuery]);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    if (query.length === 0) return;
    const params = new URLSearchParams(fixedParams);
    params.set(searchParam, query);
    navigate(`${resultsPath}?${params.toString()}`);
    onSearch?.();
  };

  return (
    <Box
      component="form"
      role="search"
      onSubmit={submit}
      sx={{
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        pl: 1.5,
        borderRadius: 1,
        bgcolor: 'action.hover',
        border: 1,
        borderColor: 'divider',
        '&:focus-within': { borderColor: 'primary.main' },
      }}
    >
      <InputBase
        type="search"
        value={text}
        placeholder={label}
        onChange={(event) => setText(event.target.value)}
        inputProps={{ 'aria-label': label }}
        sx={{ flex: 1, color: 'inherit' }}
      />
      <IconButton type="submit" color="inherit" aria-label={label}>
        <SearchIcon />
      </IconButton>
    </Box>
  );
};
