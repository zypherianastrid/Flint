import { createContext, useContext } from 'react';

export const PopoverCloseContext = createContext<(() => void) | null>(null);

export function usePopoverClose(): (() => void) | null {
  return useContext(PopoverCloseContext);
}
