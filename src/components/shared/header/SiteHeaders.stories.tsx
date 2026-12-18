import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ReactoryContext } from '@reactory/client-core/api/ApiProvider';
import { storyReactory } from '../navigation/storyReactory';
import CommerceHeader from './CommerceHeader';
import ContentHeader from './ContentHeader';
import MobileBottomHeader from './MobileBottomHeader';
import MobileDrawerHeader from './MobileDrawerHeader';
import TabsHeader from './TabsHeader';

const meta: Meta = {
  title: 'Reactory/Shared/Header/Site Headers',
  decorators: [
    (Story) => (
      <ReactoryContext.Provider value={storyReactory as never}>
        <MemoryRouter initialEntries={['/women/boots']}>
          <Story />
          <div style={{ height: 1200 }} />
        </MemoryRouter>
      </ReactoryContext.Provider>
    ),
  ],
};

export default meta;

type Story = StoryObj;

// Stories run in an iframe, where headers hide themselves by default.
export const Content: Story = {
  render: () => <ContentHeader showWhenEmbedded searchPath="/search" />,
};

export const ContentCentered: Story = {
  render: () => <ContentHeader showWhenEmbedded layout="centered" searchPath="/search" />,
};

export const Commerce: Story = {
  render: () => <CommerceHeader showWhenEmbedded searchPath="/search" announcement="Free delivery on orders over 50" />,
};

export const TabsPortal: Story = {
  render: () => <TabsHeader showWhenEmbedded />,
};

export const MobileDrawer: Story = {
  render: () => <MobileDrawerHeader showWhenEmbedded searchPath="/search" />,
};

export const MobileBottom: Story = {
  render: () => <MobileBottomHeader showWhenEmbedded />,
};
