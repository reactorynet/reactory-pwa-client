import { createTheme } from '@mui/material/styles';
import { applyViewport, viewportMediaQuery } from '../viewport';

const { breakpoints } = createTheme();

describe('viewportMediaQuery', () => {
  it('turns a breakpoint key into the range the theme gives it', () => {
    expect(viewportMediaQuery({ sizes: ['xs'] }, breakpoints))
      .toBe('(min-width:0px) and (max-width:599.95px)');
    expect(viewportMediaQuery({ sizes: ['xl'] }, breakpoints)).toBe('(min-width:1536px)');
  });

  it('joins several sizes as alternatives', () => {
    expect(viewportMediaQuery({ sizes: ['xs', 'xl'] }, breakpoints))
      .toBe('(min-width:0px) and (max-width:599.95px), (min-width:1536px)');
  });

  it('covers every width exactly once with the device names', () => {
    expect(viewportMediaQuery({ sizes: ['mobile'] }, breakpoints)).toBe('(max-width:599.95px)');
    expect(viewportMediaQuery({ sizes: ['tablet'] }, breakpoints))
      .toBe('(min-width:600px) and (max-width:1199.95px)');
    expect(viewportMediaQuery({ sizes: ['desktop'] }, breakpoints)).toBe('(min-width:1200px)');
  });

  it('follows a theme that moves its breakpoints or names its own', () => {
    const moved = createTheme({ breakpoints: { values: { xs: 0, sm: 480, md: 800, lg: 1000, xl: 1400 } } });
    expect(viewportMediaQuery({ sizes: ['mobile'] }, moved.breakpoints)).toBe('(max-width:479.95px)');

    const named = createTheme({
      breakpoints: { values: { mobile: 0, tablet: 700, desktop: 1100 } as never },
    });
    expect(viewportMediaQuery({ sizes: ['tablet'] }, named.breakpoints))
      .toBe('(min-width:700px) and (max-width:1099.95px)');
  });

  it('leaves no gap between a maxWidth and the next minWidth', () => {
    expect(viewportMediaQuery({ maxWidth: 767 }, breakpoints)).toBe('(max-width:767.95px)');
    expect(viewportMediaQuery({ minWidth: 768 }, breakpoints)).toBe('(min-width:768px)');
  });

  it('requires both when sizes and a width are given', () => {
    expect(viewportMediaQuery({ sizes: ['sm', 'md'], minWidth: 700 }, breakpoints)).toBe(
      '(min-width:600px) and (max-width:899.95px) and (min-width:700px), '
      + '(min-width:900px) and (max-width:1199.95px) and (min-width:700px)',
    );
  });

  it('never applies an entry that names no usable size', () => {
    expect(viewportMediaQuery({}, breakpoints)).toBeNull();
    expect(viewportMediaQuery({ sizes: [] }, breakpoints)).toBeNull();
    expect(viewportMediaQuery({ sizes: ['phone'] }, breakpoints)).toBeNull();
    expect(viewportMediaQuery({ sizes: null, minWidth: null, maxWidth: null }, breakpoints)).toBeNull();
  });
});

describe('applyViewport', () => {
  const slot = {
    show: true,
    componentFqn: 'core.Header@1.0.0',
    props: { title: 'Shop', dense: false },
    propsMap: { 'reactory.$user': 'user' },
  };

  it('returns the slot when nothing matched', () => {
    expect(applyViewport(slot, undefined)).toBe(slot);
  });

  it('replaces the component without leaking the old props into it', () => {
    expect(applyViewport(slot, { componentFqn: 'core.MobileHeader@1.0.0', props: { items: 4 } })).toMatchObject({
      show: true,
      componentFqn: 'core.MobileHeader@1.0.0',
      props: { items: 4 },
      propsMap: undefined,
    });
  });

  it('merges props when the component stays the same', () => {
    expect(applyViewport(slot, { props: { dense: true } })).toMatchObject({
      componentFqn: 'core.Header@1.0.0',
      props: { title: 'Shop', dense: true },
      propsMap: { 'reactory.$user': 'user' },
    });
  });

  it('inherits show unless the entry sets it', () => {
    expect(applyViewport(slot, { show: null }).show).toBe(true);
    expect(applyViewport(slot, { show: false }).show).toBe(false);
    expect(applyViewport({ ...slot, show: false }, { show: true }).show).toBe(true);
  });
});
