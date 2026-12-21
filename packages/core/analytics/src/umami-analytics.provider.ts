import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

import { ConfigService } from '@igo2/core/config';

import {
  ANALYTICS_ADAPTERS,
  AnalyticsAdapter,
  AnalyticsBaseUser,
  AnalyticsFeature,
  AnalyticsOptions,
  UmamiAnalyticsOptions
} from './analytics.interface';

type UmamiEventData = Record<string, unknown>;

interface UmamiTracker {
  track(eventName: string, data?: UmamiEventData): void;
  identify(uniqueId: string): void;
}

interface UmamiWindow extends Window {
  umami?: UmamiTracker;
}

const DEFAULT_UMAMI_SCRIPT_URL = 'https://cloud.umami.is/script.js';

const UMAMI_OPTIONS = new InjectionToken<UmamiAnalyticsOptions>(
  'UMAMI_ANALYTICS_OPTIONS'
);

export function withUmami(options?: UmamiAnalyticsOptions): AnalyticsFeature {
  return {
    providers: [
      {
        provide: UMAMI_OPTIONS,
        useFactory: () => {
          const config = inject(ConfigService, { optional: true });
          const configuredOptions =
            config?.getConfig<AnalyticsOptions>('analytics')?.umami;
          return { ...configuredOptions, ...options };
        }
      },
      {
        provide: ANALYTICS_ADAPTERS,
        useClass: UmamiAnalyticsAdapter,
        multi: true
      }
    ]
  };
}

class UmamiAnalyticsAdapter implements AnalyticsAdapter {
  private readonly document = inject(DOCUMENT);
  private readonly options = inject(UMAMI_OPTIONS);
  private readonly pendingCalls: ((tracker: UmamiTracker) => void)[] = [];
  private readonly enabled = Boolean(this.options.websiteId);

  constructor() {
    if (this.enabled) {
      this.initialize();
    }
  }

  public setUser(user: AnalyticsBaseUser | null): void {
    // Umami does not provide a tracker function to clear an identified session.
    if (user?.id !== undefined && user.id !== null) {
      const uniqueId = String(user.id);
      this.call((tracker) => tracker.identify(uniqueId));
    }
  }

  public trackSearch(term: string, nbResults: number): void {
    this.track('search', { term, nbResults });
  }

  public trackEvent(category: string, action: string, name: string): void {
    this.track(`${category}:${action}`, { name });
  }

  public trackLayer(
    category: string,
    action: string,
    parameters: unknown
  ): void {
    this.track(`${category}:${action}`, { parameters });
  }

  private initialize(): void {
    const websiteId = this.options.websiteId;
    if (!websiteId) {
      return;
    }

    const script = this.document.createElement('script');
    script.defer = true;
    script.src = this.options.scriptUrl ?? DEFAULT_UMAMI_SCRIPT_URL;
    script.dataset['websiteId'] = websiteId;

    if (this.options.hostUrl) {
      script.dataset['hostUrl'] = this.options.hostUrl;
    }

    script.addEventListener('load', () => this.flush());
    script.addEventListener('error', () => {
      console.error(`Umami tracker failed to load: ${script.src}`);
      this.pendingCalls.length = 0;
    });

    this.document.head.appendChild(script);
  }

  private track(eventName: string, data: UmamiEventData): void {
    this.call((tracker) => tracker.track(eventName, data));
  }

  private call(callback: (tracker: UmamiTracker) => void): void {
    if (!this.enabled) {
      return;
    }

    const tracker = this.umami;
    if (tracker) {
      callback(tracker);
      return;
    }

    this.pendingCalls.push(callback);
  }

  private flush(): void {
    const tracker = this.umami;
    if (!tracker) {
      console.error('Umami tracker loaded without exposing its API.');
      this.pendingCalls.length = 0;
      return;
    }

    for (const callback of this.pendingCalls.splice(0)) {
      callback(tracker);
    }
  }

  private get umami(): UmamiTracker | undefined {
    const window = this.document.defaultView as UmamiWindow | null;
    return window?.umami;
  }
}
