import React from 'react';
import { render, screen } from '@testing-library/react';
import UserHomeFolderPanel from '../UserHomeFolderPanel';

const renderPanel = (open: boolean) =>
  render(
    <UserHomeFolderPanel open={open}>
      <button type="button">Close files panel</button>
    </UserHomeFolderPanel>,
  );

const panelOf = (button: HTMLElement): HTMLElement => {
  const panel = button.closest('.MuiPaper-root');
  if (!(panel instanceof HTMLElement)) throw new Error('panel not found');
  return panel;
};

describe('<UserHomeFolderPanel />', () => {
  it('keeps the panel inside a clip layer covering only its host', () => {
    renderPanel(false);
    const clip = panelOf(screen.getByRole('button', { hidden: true })).parentElement;

    expect(clip).toHaveStyle({
      position: 'absolute',
      top: '0px',
      left: '0px',
      right: '0px',
      bottom: '0px',
      overflow: 'hidden',
      'pointer-events': 'none',
    });
  });

  it('moves the closed panel past the edge and hides its controls', () => {
    renderPanel(false);
    const button = screen.getByRole('button', { hidden: true });

    expect(panelOf(button)).toHaveStyle({ transform: 'translateX(100%)', visibility: 'hidden' });
    expect(button).not.toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('hides the closed panel only once its slide-out has finished', () => {
    renderPanel(false);
    const panel = panelOf(screen.getByRole('button', { hidden: true }));

    expect(getComputedStyle(panel).transition).toContain('visibility 0s linear 0.3s');
  });

  it('shows the open panel and its controls', () => {
    renderPanel(true);
    const button = screen.getByRole('button', { name: 'Close files panel' });

    expect(panelOf(button)).toHaveStyle({
      transform: 'translateX(0)',
      visibility: 'visible',
      'pointer-events': 'auto',
    });
    expect(button).toBeVisible();
  });
});
