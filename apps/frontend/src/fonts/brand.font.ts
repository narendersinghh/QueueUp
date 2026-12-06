import localFont from 'next/font/local';

// QueueUp brand type: Inter for UI text, Inter Tight for headings.
export const bodyFont = localFont({
  src: [
    { path: './inter/Inter.woff2', weight: '100 900', style: 'normal' },
    { path: './inter/Inter-Italic.woff2', weight: '100 900', style: 'italic' },
  ],
  variable: '--font-body',
  display: 'swap',
});

export const headingFont = localFont({
  src: [{ path: './inter-tight/InterTight.woff2', weight: '100 900', style: 'normal' }],
  variable: '--font-heading',
  display: 'swap',
});

export const brandFonts = `${bodyFont.variable} ${headingFont.variable} ${bodyFont.className}`;
