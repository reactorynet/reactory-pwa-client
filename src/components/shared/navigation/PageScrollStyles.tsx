import React from 'react';
import { GlobalStyles } from '@mui/material';

const styles = { '#reactory_paper_root': { minHeight: '100dvh', maxHeight: 'none' } };

/**
 * Makes the page root at least as tall as the window and free to grow with its
 * content, while a site header or footer is mounted. A sticky header then stays
 * for the whole page, and a footer reaches the bottom of a short one.
 */
export const PageScrollStyles: React.FC = () => <GlobalStyles styles={styles} />;
