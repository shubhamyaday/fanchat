import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

const both = (c: string): [string, string] => [c, c];
export const fanchatTheme = defineTheme({
  name: 'fanchat',
  extends: neutralTheme,
  tokens: {
    '--color-accent': both('#c8104e'), '--color-on-accent': both('#ffffff'), '--color-accent-muted': both('#fbe3ec'), '--color-text-accent': both('#b00d44'),
    '--color-text-primary': both('#2b0f26'), '--color-text-secondary': both('#6a5065'),
    '--color-background-body': both('#fbf7fa'), '--color-background-surface': both('#ffffff'), '--color-background-card': both('#ffffff'),
    '--color-background-popover': both('#ffffff'), '--color-background-muted': both('#f3eaf1'), '--color-background-inverted': both('#2b0f26'),
    '--color-neutral': both('#2b0f2612'), '--color-border': both('#e8dce5'), '--color-overlay': both('#2b0f26b3'),
    '--font-family-body': "'Instrument Sans Variable', system-ui, sans-serif",
    '--font-family-heading': "'Anybody Variable', 'Instrument Sans Variable', system-ui, sans-serif",
    '--text-body-size': '1rem', '--text-label-size': '1rem', '--text-supporting-size': '0.875rem',
    '--text-heading-1-size': '2rem', '--text-heading-2-size': '1.375rem', '--text-heading-3-size': '1.125rem', '--text-heading-1-leading': '1.1',
    '--radius-element': '12px', '--radius-container': '20px',
    '--size-element-md': '44px', '--size-element-lg': '52px',
  },
  components: { button: { 'size:lg': { paddingInline: '22px', fontWeight: '600' }, 'size:md': { paddingInline: '16px' } } },
} as any);
