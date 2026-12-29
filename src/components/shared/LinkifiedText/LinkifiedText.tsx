import React from 'react';
import { Link, Typography, TypographyProps } from '@mui/material';
import { splitTextLinks } from '../../../utils/linkify';

export interface LinkifiedTextProps extends Omit<TypographyProps, 'children'> {
  /** Plain text that may contain bare URLs (`https://…` or `www.…`). */
  text?: string | null;
  /** Colour applied to the generated links. Defaults to the theme primary colour. */
  linkColor?: string;
}

/**
 * Renders a plain-text string, turning any bare URL in it into a clickable
 * link that opens in a new tab. Text and URL detection are shared with the
 * rich-content renderer via `utils/linkify`, so punctuation trimming and the
 * accepted URL forms behave identically everywhere.
 */
export const LinkifiedText: React.FC<LinkifiedTextProps> = ({
  text,
  linkColor = 'primary.main',
  sx,
  ...typographyProps
}) => {
  const value = text ?? '';
  const parts = React.useMemo(() => splitTextLinks(value), [value]);
  const hasLinks = parts.some((part) => part.type === 'link');

  if (!hasLinks) {
    return (
      <Typography {...typographyProps} sx={sx}>
        {value}
      </Typography>
    );
  }

  return (
    <Typography {...typographyProps} sx={sx}>
      {parts.map((part, index) =>
        part.type === 'link' ? (
          <Link
            key={`${index}-${part.href}`}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            underline="hover"
            title={part.href}
            onClick={(event) => event.stopPropagation()}
            sx={{
              color: linkColor,
              fontWeight: 'inherit',
              wordBreak: 'break-all',
              cursor: 'pointer',
            }}
          >
            {part.value}
          </Link>
        ) : (
          <React.Fragment key={`text-${index}`}>{part.value}</React.Fragment>
        )
      )}
    </Typography>
  );
};

export default LinkifiedText;
