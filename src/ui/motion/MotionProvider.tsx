import React, { createContext, useContext, useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import { getMotionScale, MOTION_TOKENS, type AnimationSpeed } from '../tokens';

export interface MotionSettings {
  animationSpeed: AnimationSpeed;
  reduceAnimations: boolean;
  scale: number;
  duration: (key: keyof typeof MOTION_TOKENS.durationsSec) => number;
}

const MotionSettingsContext = createContext<MotionSettings>({
  animationSpeed: 'normal',
  reduceAnimations: false,
  scale: 1,
  duration: (key) => MOTION_TOKENS.durationsSec[key],
});

export interface MotionProviderProps {
  children: React.ReactNode;
  animationSpeed?: AnimationSpeed;
  reduceAnimations?: boolean;
}

/** Provides motion configuration synced with `prefers-reduced-motion` and user animation speed. */
export function MotionProvider({
  children,
  animationSpeed = 'normal',
  reduceAnimations = false,
}: MotionProviderProps) {
  const scale = getMotionScale(animationSpeed, reduceAnimations);

  const value = useMemo<MotionSettings>(
    () => ({
      animationSpeed,
      reduceAnimations,
      scale,
      duration: (key) => MOTION_TOKENS.durationsSec[key] * scale,
    }),
    [animationSpeed, reduceAnimations, scale],
  );

  return (
    <MotionSettingsContext.Provider value={value}>
      <MotionConfig reducedMotion={scale === 0 ? 'always' : 'user'}>{children}</MotionConfig>
    </MotionSettingsContext.Provider>
  );
}

export function useMotionSettings(): MotionSettings {
  return useContext(MotionSettingsContext);
}
