import React, { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Icon, Tab, Tabs, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useArtifactContext } from '../ArtifactContext';
import { resolveCaption } from '../binding';
import { ArtifactBlock, ArtifactPanel } from '../types';

interface PanelsBlockProps {
  block: ArtifactBlock;
  renderBlocks: (blocks: ArtifactBlock[]) => React.ReactNode;
}

/** Panels as tabs. Only the open tab is mounted. */
export const TabsBlock: React.FC<PanelsBlockProps> = ({ block, renderBlocks }) => {
  const { scope } = useArtifactContext();
  const panels = block.panels || [];
  const [active, setActive] = useState(panels[0]?.id);
  const open = panels.find((panel) => panel.id === active) || panels[0];
  if (!open) return null;

  return (
    <Box>
      <Tabs
        value={open.id}
        onChange={(_event, value) => setActive(value)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label={block.title || 'Sections'}
        sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}
      >
        {panels.map((panel) => (
          <Tab
            key={panel.id}
            id={`${block.id}-tab-${panel.id}`}
            aria-controls={`${block.id}-panel-${panel.id}`}
            value={panel.id}
            label={resolveCaption(panel.title, scope)}
            icon={panel.icon ? <Icon>{panel.icon}</Icon> : undefined}
            iconPosition="start"
          />
        ))}
      </Tabs>
      <Box
        key={open.id}
        role="tabpanel"
        id={`${block.id}-panel-${open.id}`}
        aria-labelledby={`${block.id}-tab-${open.id}`}
      >
        {renderBlocks(open.blocks)}
      </Box>
    </Box>
  );
};

const AccordionPanel: React.FC<{ panel: ArtifactPanel; expanded: boolean } & Pick<PanelsBlockProps, 'renderBlocks'>> = ({
  panel,
  expanded,
  renderBlocks,
}) => {
  const { scope } = useArtifactContext();
  return (
    <Accordion defaultExpanded={expanded} slotProps={{ transition: { unmountOnExit: true } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        {panel.icon && <Icon sx={{ mr: 1 }}>{panel.icon}</Icon>}
        <Typography component="span">{resolveCaption(panel.title, scope)}</Typography>
      </AccordionSummary>
      <AccordionDetails>{renderBlocks(panel.blocks)}</AccordionDetails>
    </Accordion>
  );
};

/** Panels under each other, the first one open. */
export const AccordionBlock: React.FC<PanelsBlockProps> = ({ block, renderBlocks }) => (
  <Box>
    {(block.panels || []).map((panel, index) => (
      <AccordionPanel key={panel.id} panel={panel} expanded={index === 0} renderBlocks={renderBlocks} />
    ))}
  </Box>
);
