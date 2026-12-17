import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardActionArea,
  CardActions,
  CardContent,
  Chip,
  Container,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Grid,
  Icon,
  Pagination,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { useReactory } from '@reactory/client-core/api/ApiProvider';
import { ARTIFACTS_QUERY, DELETE_ARTIFACT_MUTATION } from './graphql';
import { Artifact } from './types';

type ArtifactSummary = Omit<Artifact, 'definition'>;

const PAGE_SIZE = 24;
const SEARCH_DELAY_MS = 300;

/** Lists the artifacts that the signed-in user may open. */
export const ReactoryArtifactGallery: React.FC = () => {
  const reactory = useReactory();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ArtifactSummary[] | null>(null);
  const [total, setTotal] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ArtifactSummary | null>(null);
  const latest = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => { setTerm(search); setPage(1); }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    try {
      const { data, errors } = await reactory.graphqlQuery<any, any>(
        ARTIFACTS_QUERY,
        { search: term, paging: { page, pageSize: PAGE_SIZE } },
        { fetchPolicy: 'network-only' },
      );
      if (request !== latest.current) return;
      if (errors?.length) throw new Error(errors[0].message);
      setItems(data?.ReactoryArtifacts?.artifacts || []);
      setTotal(data?.ReactoryArtifacts?.paging?.total || 0);
      setProblem(null);
    } catch (loadError) {
      if (request !== latest.current) return;
      setProblem((loadError as Error).message);
      setItems((current) => current || []);
    }
  }, [reactory, term, page]);

  useEffect(() => { load(); }, [load]);

  const remove = async () => {
    const { slug } = deleting;
    setDeleting(null);
    try {
      const { data, errors } = await reactory.graphqlMutation<any, any>(DELETE_ARTIFACT_MUTATION, { slug }) as any;
      const result = data?.ReactoryArtifactDelete;
      if (errors?.length || !result?.success) {
        setProblem(errors?.[0]?.message || result?.message || 'The artifact was not deleted.');
        return;
      }
      load();
    } catch (deleteError) {
      setProblem((deleteError as Error).message);
    }
  };

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3, alignItems: { sm: 'center' } }}>
        <Typography variant="h4" component="h1" sx={{ flexGrow: 1 }}>Artifacts</Typography>
        <TextField
          size="small"
          type="search"
          label="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </Stack>
      {problem && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setProblem(null)}>{problem}</Alert>}
      {items?.length === 0 && !problem && (
        <Typography sx={{ color: 'text.secondary' }}>
          {term ? `Nothing matches "${term}".` : 'There are no artifacts yet. Ask an assistant to build a page for you.'}
        </Typography>
      )}
      <Grid container spacing={2}>
        {items === null && [0, 1, 2].map((key) => (
          <Grid key={key} size={{ xs: 12, sm: 6, md: 4 }}><Skeleton variant="rounded" height={160} /></Grid>
        ))}
        {(items || []).map((item) => (
          <Grid key={item.id} size={{ xs: 12, sm: 6, md: 4 }}>
            <Card variant="outlined" sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <CardActionArea onClick={() => navigate(item.url)} sx={{ flexGrow: 1, display: 'flex', justifyContent: 'flex-start', alignItems: 'flex-start' }}>
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Icon color="action">{item.icon || 'web'}</Icon>
                    <Typography variant="h6" component="h2" noWrap>{item.title}</Typography>
                  </Box>
                  <Typography variant="body2" sx={{ color: 'text.secondary', my: 1 }}>{item.description}</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>{item.url}</Typography>
                </CardContent>
              </CardActionArea>
              <CardActions>
                <Chip
                  size="small"
                  color={item.status === 'published' ? 'success' : 'warning'}
                  label={item.status === 'published' ? 'Published' : 'Draft'}
                />
                {item.hasUnpublishedChanges && <Chip size="small" variant="outlined" label="Newer draft" />}
                <Box sx={{ flexGrow: 1 }} />
                {item.canEdit && (item.canPublish || item.status === 'draft') && (
                  <Button size="small" variant="text" color="error" onClick={() => setDeleting(item)}>Delete</Button>
                )}
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>
      {total > PAGE_SIZE && (
        <Pagination
          sx={{ mt: 3 }}
          page={page}
          count={Math.ceil(total / PAGE_SIZE)}
          onChange={(_event, next) => setPage(next)}
        />
      )}
      <Dialog open={deleting !== null} onClose={() => setDeleting(null)}>
        <DialogTitle>Delete {deleting?.title}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            The page is removed and cannot be restored. The content and forms it shows are kept.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button color="error" onClick={remove}>Delete</Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default ReactoryArtifactGallery;
