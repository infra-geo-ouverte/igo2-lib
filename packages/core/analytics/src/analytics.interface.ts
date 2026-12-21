import { InjectionToken, Provider } from '@angular/core';

import { BaseUser } from '@igo2/core/user';

export interface MatomoAnalyticsOptions {
  siteId?: string;
  scriptUrl?: string;
  trackerUrl?: string;
}

export interface UmamiAnalyticsOptions {
  websiteId?: string;
  scriptUrl?: string;
  hostUrl?: string;
}

export interface AnalyticsOptions {
  matomo?: MatomoAnalyticsOptions;
  umami?: UmamiAnalyticsOptions;
}

export interface AnalyticsBaseUser extends BaseUser {
  sourceId?: string | number;
}

export interface AnalyticsAdapter {
  setUser(user: AnalyticsBaseUser | null, profils?: string[]): void;
  trackSearch(term: string, nbResults: number): void;
  trackEvent(category: string, action: string, name: string): void;
  trackLayer(category: string, action: string, parameters: unknown): void;
}

export interface AnalyticsFeature {
  providers: Provider[];
}

export const ANALYTICS_ADAPTERS = new InjectionToken<AnalyticsAdapter[]>(
  'ANALYTICS_ADAPTERS'
);
