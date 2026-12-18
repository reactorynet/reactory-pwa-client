import React from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { MemoryRouter } from 'react-router-dom';
import { ReactoryContext } from '@reactory/client-core/api/ApiProvider';
import { storyReactory } from '../navigation/storyReactory';
import { BottomNavigationFooter, CommerceFooter, ContentFooter, MinimalFooter } from './index';

const meta: Meta = {
  title: 'Reactory/Shared/Footer/Site Footers',
  decorators: [
    (Story) => (
      <ReactoryContext.Provider value={storyReactory as never}>
        <MemoryRouter initialEntries={['/cart']}>
          <Story />
        </MemoryRouter>
      </ReactoryContext.Provider>
    ),
  ],
};

export default meta;

type Story = StoryObj;

export const Content: Story = {
  render: () => <ContentFooter description="Independent reporting on design, food and travel." />,
};

export const Commerce: Story = {
  render: () => <CommerceFooter paymentMethods={['Visa', 'Mastercard', 'PayPal']} />,
};

export const Minimal: Story = {
  render: () => <MinimalFooter />,
};

export const BottomNavigation: Story = {
  render: () => <BottomNavigationFooter />,
};
