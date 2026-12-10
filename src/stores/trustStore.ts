import { create } from 'zustand';

const TRUSTED_ROOTS_KEY = 'flint.trustedWorkspaces';

function loadTrustedRoots(): string[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return ['flint'];
    const raw = window.localStorage.getItem(TRUSTED_ROOTS_KEY);
    if (!raw) return ['flint'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : ['flint'];
  } catch {
    return ['flint'];
  }
}

function saveTrustedRoots(roots: string[]) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TRUSTED_ROOTS_KEY, JSON.stringify(roots));
    }
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export interface TrustStoreState {
  trustedRoots: string[];
  pendingPromptRoot: string | null;
  isTrusted: (root: string | null | undefined) => boolean;
  trustRoot: (root: string) => void;
  untrustRoot: (root: string) => void;
  requestTrust: (root: string) => void;
  clearPrompt: () => void;
}

export const useTrustStore = create<TrustStoreState>((set, get) => ({
  trustedRoots: loadTrustedRoots(),
  pendingPromptRoot: null,

  isTrusted: (root) => {
    if (!root || root === 'flint') return true;
    const norm = root.replace(/[\\/]+$/, '').toLowerCase();
    return get().trustedRoots.some((r) => r.replace(/[\\/]+$/, '').toLowerCase() === norm);
  },

  trustRoot: (root) =>
    set((state) => {
      const trimmed = root.trim();
      if (!trimmed) return state;
      const next = Array.from(new Set([...state.trustedRoots, trimmed]));
      saveTrustedRoots(next);
      return { trustedRoots: next, pendingPromptRoot: null };
    }),

  untrustRoot: (root) =>
    set((state) => {
      const norm = root.replace(/[\\/]+$/, '').toLowerCase();
      const next = state.trustedRoots.filter((r) => r.replace(/[\\/]+$/, '').toLowerCase() !== norm);
      saveTrustedRoots(next);
      return { trustedRoots: next };
    }),

  requestTrust: (root) => set({ pendingPromptRoot: root }),
  clearPrompt: () => set({ pendingPromptRoot: null }),
}));
