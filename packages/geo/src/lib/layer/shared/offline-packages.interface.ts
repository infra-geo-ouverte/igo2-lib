import { InjectionToken } from '@angular/core';

export interface OfflinePackages {
  isLayerDownloaded(url: string): boolean;
}

export const OFFLINE_PACKAGES = new InjectionToken<OfflinePackages>(
  'OFFLINE_PACKAGES'
);
