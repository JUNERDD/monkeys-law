import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import { FpsGovernor } from '../../render/fpsMonitor.js';
import {
  detectHardwareQualityTier,
  isMobileGraphicsDevice,
  probeHardwareCapabilities,
  readStoredGraphicsSettings,
  resolveGraphicsProfile,
  writeStoredGraphicsSettings,
} from '../../render/graphicsSettings.js';
import type {
  GraphicsQualityTier,
  GraphicsSettings,
  ResolvedGraphicsProfile,
} from '../../render/graphicsSettings.js';

export function resolveGovernorMaxTier(
  detectedTier: GraphicsQualityTier,
  isMobile = isMobileGraphicsDevice(),
): GraphicsQualityTier {
  if (isMobile) return 'medium';
  return detectedTier === 'low' ? 'medium' : 'high';
}

export function useGraphicsSettings(rendererRef: MutableRefObject<ArenaRenderer | null>) {
  const [hardwareCaps] = useState(() => probeHardwareCapabilities());
  const isMobileDevice = useMemo(() => isMobileGraphicsDevice(hardwareCaps), [hardwareCaps]);
  const [detectedHardwareTier] = useState<GraphicsQualityTier>(() =>
    detectHardwareQualityTier(hardwareCaps),
  );
  const governorMaxTier = resolveGovernorMaxTier(detectedHardwareTier, isMobileDevice);
  const [autoEffectiveTier, setAutoEffectiveTier] =
    useState<GraphicsQualityTier>(detectedHardwareTier);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(() =>
    readStoredGraphicsSettings(undefined, { isMobile: isMobileDevice }),
  );
  const [fpsGovernor] = useState(
    () => new FpsGovernor(detectedHardwareTier, { maxTier: governorMaxTier }),
  );

  const resolvedGraphicsProfile = useMemo<ResolvedGraphicsProfile>(
    () => resolveGraphicsProfile(graphicsSettings, autoEffectiveTier, { isMobile: isMobileDevice }),
    [graphicsSettings, autoEffectiveTier, isMobileDevice],
  );

  const graphicsSettingsRef = useRef<GraphicsSettings>(graphicsSettings);
  const autoEffectiveTierRef = useRef<GraphicsQualityTier>(autoEffectiveTier);
  const resolvedGraphicsProfileRef = useRef<ResolvedGraphicsProfile>(resolvedGraphicsProfile);

  useEffect(() => {
    graphicsSettingsRef.current = graphicsSettings;
    autoEffectiveTierRef.current = autoEffectiveTier;
    resolvedGraphicsProfileRef.current = resolvedGraphicsProfile;
    const renderer = rendererRef.current;
    if (renderer) {
      renderer.setGraphicsProfile?.(resolvedGraphicsProfile);
      if (!resolvedGraphicsProfile.showFps) {
        renderer.setCurrentFps?.(null);
      }
      if (!resolvedGraphicsProfile.showPacketLoss) {
        renderer.setPacketLossPct?.(null);
      }
    }
  }, [autoEffectiveTier, graphicsSettings, rendererRef, resolvedGraphicsProfile]);

  const handleChangeGraphicsSettings = useCallback(
    (next: GraphicsSettings) => {
      const prevPreset = graphicsSettingsRef.current.preset;
      graphicsSettingsRef.current = next;
      setGraphicsSettings(next);
      writeStoredGraphicsSettings(next);

      let nextAutoTier = autoEffectiveTierRef.current;
      if (next.preset === 'auto' && prevPreset !== 'auto') {
        fpsGovernor.reset(detectedHardwareTier, governorMaxTier);
        nextAutoTier = detectedHardwareTier;
        autoEffectiveTierRef.current = nextAutoTier;
        setAutoEffectiveTier(nextAutoTier);
      }

      const nextProfile = resolveGraphicsProfile(next, nextAutoTier, { isMobile: isMobileDevice });
      resolvedGraphicsProfileRef.current = nextProfile;
      const renderer = rendererRef.current;
      if (renderer) {
        renderer.setGraphicsProfile?.(nextProfile);
        if (!nextProfile.showFps) {
          renderer.setCurrentFps?.(null);
        }
        if (!nextProfile.showPacketLoss) {
          renderer.setPacketLossPct?.(null);
        }
      }
    },
    [detectedHardwareTier, fpsGovernor, governorMaxTier, isMobileDevice, rendererRef],
  );

  const handleAutoTierChanged = useCallback((nextTier: GraphicsQualityTier) => {
    autoEffectiveTierRef.current = nextTier;
    setAutoEffectiveTier(nextTier);
  }, []);

  return {
    isMobileDevice,
    detectedHardwareTier,
    autoEffectiveTier,
    graphicsSettings,
    graphicsSettingsRef,
    resolvedGraphicsProfile,
    resolvedGraphicsProfileRef,
    fpsGovernor,
    handleChangeGraphicsSettings,
    handleAutoTierChanged,
  };
}
