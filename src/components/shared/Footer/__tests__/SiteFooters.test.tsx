import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import { installMatchMedia } from '@reactory/client-core/app/router/__tests__/matchMedia';
import { createNavigationReactory, renderNavigation } from '../../navigation/__tests__/navigationTestUtils';
import { BottomNavigationFooter, CommerceFooter, ContentFooter, MinimalFooter } from '../index';

describe('site footers', () => {
  let media: ReturnType<typeof installMatchMedia>;

  beforeEach(() => { media = installMatchMedia(1280); });
  afterEach(() => media.restore());

  const YEAR = new Date().getFullYear();

  it('ContentFooter groups links by their parent and adds social and legal links', () => {
    renderNavigation(<ContentFooter description="Good things" />, createNavigationReactory().reactory);
    const navigation = screen.getByRole('navigation', { name: 'Footer navigation' });
    expect(within(navigation).getByText('Help')).toBeInTheDocument();
    expect(within(navigation).getByRole('link', { name: 'Delivery' })).toHaveAttribute('href', '/help/delivery');

    const careers = within(navigation).getByRole('link', { name: 'Careers' });
    expect(careers).toHaveAttribute('target', '_blank');
    expect(careers).toHaveAttribute('rel', 'noopener noreferrer');

    expect(screen.getByText('Good things')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Instagram' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
    expect(screen.getByText(`© ${YEAR} Example Shop. All rights reserved.`)).toBeInTheDocument();
  });

  it('raises the event of an event link', () => {
    const { reactory } = createNavigationReactory();
    renderNavigation(<ContentFooter />, reactory);
    fireEvent.click(screen.getByRole('button', { name: 'Chat' }));
    expect(reactory.emit).toHaveBeenCalledWith('onOpenChat', { from: 'footer' });
  });

  it('CommerceFooter shows promises and payment methods and folds its columns on a small screen', () => {
    const { reactory } = createNavigationReactory();
    const { unmount } = renderNavigation(
      <CommerceFooter paymentMethods={['Card', { label: 'Wallet', image: '/wallet.svg' }]} />,
      reactory,
    );
    expect(screen.getByText('Free delivery')).toBeInTheDocument();
    const methods = screen.getByRole('list', { name: 'Accepted payment methods' });
    expect(within(methods).getByText('Card')).toBeInTheDocument();
    expect(within(methods).getByAltText('Wallet')).toHaveAttribute('src', '/wallet.svg');
    expect(screen.queryByRole('button', { name: 'Help' })).toBeNull();
    unmount();

    media.setWidth(390);
    renderNavigation(<CommerceFooter />, reactory);
    expect(screen.getByRole('button', { name: 'Help' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Accepted payment methods' })).toBeNull();
  });

  it('MinimalFooter is one line and accepts its own notice', () => {
    renderNavigation(<MinimalFooter copyright="Example Ltd" />, createNavigationReactory().reactory);
    expect(screen.getByText('Example Ltd')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Privacy' })).toBeInTheDocument();
    expect(screen.queryByText('Help')).toBeNull();
  });

  it('BottomNavigationFooter falls back to the side menu', () => {
    const { reactory } = createNavigationReactory({
      menus: [{ target: 'left-nav', entries: [{ title: 'Orders', icon: 'list', link: '/orders' }] }],
    });
    renderNavigation(<BottomNavigationFooter />, reactory, '/orders/7');
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveClass('Mui-selected');
  });
});
