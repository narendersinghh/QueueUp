import { KeyboardEvent, MouseEvent } from 'react';

// A clickable element that is not a button: Tab reaches it, and Enter or Space
// do the same as a click
export const clickable = (
  onClick: (e: any) => void,
  label?: string
): {
  role: 'button';
  tabIndex: number;
  'aria-label'?: string;
  onClick: (e: MouseEvent<any>) => void;
  onKeyDown: (e: KeyboardEvent<any>) => void;
} => ({
  role: 'button',
  tabIndex: 0,
  ...(label ? { 'aria-label': label } : {}),
  onClick,
  onKeyDown: (e) => {
    // not the keys pressed in something inside it
    if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick(e);
    }
  },
});
