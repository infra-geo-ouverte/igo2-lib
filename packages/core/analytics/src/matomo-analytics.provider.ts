import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

import { ConfigService } from '@igo2/core/config';

import {
  ANALYTICS_ADAPTERS,
  AnalyticsAdapter,
  AnalyticsBaseUser,
  AnalyticsFeature,
  AnalyticsOptions,
  MatomoAnalyticsOptions
} from './analytics.interface';

type MatomoCommand = [command: string, ...arguments_: unknown[]];

interface MatomoWindow extends Window {
  _paq?: MatomoCommand[];
}

const MATOMO_OPTIONS = new InjectionToken<MatomoAnalyticsOptions>(
  'MATOMO_ANALYTICS_OPTIONS'
);

export function withMatomo(options?: MatomoAnalyticsOptions): AnalyticsFeature {
  return {
    providers: [
      {
        provide: MATOMO_OPTIONS,
        useFactory: () => {
          const config = inject(ConfigService, { optional: true });
          const configuredOptions =
            config?.getConfig<AnalyticsOptions>('analytics')?.matomo;
          return { ...configuredOptions, ...options };
        }
      },
      {
        provide: ANALYTICS_ADAPTERS,
        useClass: MatomoAnalyticsAdapter,
        multi: true
      }
    ]
  };
}

class MatomoAnalyticsAdapter implements AnalyticsAdapter {
  private readonly document = inject(DOCUMENT);
  private readonly options = inject(MATOMO_OPTIONS);
  private readonly enabled = Boolean(
    this.options.siteId && this.options.scriptUrl && this.options.trackerUrl
  );

  constructor() {
    if (this.enabled) {
      this.initialize();
    }
  }

  public setUser(user: AnalyticsBaseUser | null, profils?: string[]): void {
    if (!user) {
      this.push(['resetUserId']);
      this.push(['deleteCustomVariable', 1, 'user']);
      this.push(['deleteCustomVariable', 2, 'name']);
      this.push(['deleteCustomVariable', 3, 'profils']);
    } else {
      this.push(['setUserId', user.id]);
      this.push(['setCustomVariable', 1, 'user', user.sourceId, 'visit']);
      this.push([
        'setCustomVariable',
        2,
        'name',
        `${user.firstName} ${user.lastName}`,
        'visit'
      ]);
      this.push(['setCustomVariable', 3, 'profils', profils, 'visit']);
    }

    this.push(['trackPageView']);
    this.push(['enableLinkTracking']);
  }

  public trackSearch(term: string, nbResults: number): void {
    this.push(['trackSiteSearch', term, false, nbResults]);
  }

  public trackEvent(category: string, action: string, name: string): void {
    this.push(['trackEvent', category, action, name]);
  }

  public trackLayer(
    category: string,
    action: string,
    parameters: unknown
  ): void {
    this.push(['trackEvent', category, action, parameters]);
  }

  private initialize(): void {
    const { siteId, scriptUrl, trackerUrl } = this.options;
    if (!siteId || !scriptUrl || !trackerUrl) {
      return;
    }

    const queue = this.paq;
    if (!queue) {
      return;
    }

    queue.push(['setTrackerUrl', trackerUrl]);
    queue.push(['setSiteId', siteId]);
    queue.push([
      'setSecureCookie',
      this.document.location?.protocol === 'https:'
    ]);

    const script = this.document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;
    script.defer = true;
    script.src = scriptUrl;
    const firstScript = this.document.getElementsByTagName('script').item(0);
    if (firstScript?.parentNode) {
      firstScript.parentNode.insertBefore(script, firstScript);
    } else {
      this.document.head.appendChild(script);
    }
  }

  private push(command: MatomoCommand): void {
    if (this.enabled) {
      this.paq?.push(command);
    }
  }

  private get paq(): MatomoCommand[] | undefined {
    const window = this.document.defaultView as MatomoWindow | null;
    if (!window) {
      return undefined;
    }
    return (window._paq ??= []);
  }
}
