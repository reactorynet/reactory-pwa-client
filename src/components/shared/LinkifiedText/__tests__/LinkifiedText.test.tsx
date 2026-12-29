import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { LinkifiedText } from '../LinkifiedText';

describe('LinkifiedText', () => {
  it('renders a bare URL as a clickable link that opens in a new tab', () => {
    render(
      <LinkifiedText
        text="Approve and merge the pull request for REACTORY-1 - https://github.com/reactorynet/reactory-express-server/pull/277"
      />
    );

    const link = screen.getByRole('link', {
      name: 'https://github.com/reactorynet/reactory-express-server/pull/277',
    });
    expect(link).toHaveAttribute(
      'href',
      'https://github.com/reactorynet/reactory-express-server/pull/277'
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(/Approve and merge the pull request/)).toBeInTheDocument();
  });

  it('leaves text without a URL as plain text with no links', () => {
    render(<LinkifiedText text="Approve the request" />);

    expect(screen.getByText('Approve the request')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not swallow trailing punctuation into the href', () => {
    render(<LinkifiedText text="See https://example.com/docs. Thanks" />);

    const link = screen.getByRole('link', { name: 'https://example.com/docs' });
    expect(link).toHaveAttribute('href', 'https://example.com/docs');
    expect(screen.getByText(/\. Thanks$/)).toBeInTheDocument();
  });

  it('qualifies www. URLs with https', () => {
    render(<LinkifiedText text="go to www.example.com" />);

    const link = screen.getByRole('link', { name: 'www.example.com' });
    expect(link).toHaveAttribute('href', 'https://www.example.com');
  });
});
