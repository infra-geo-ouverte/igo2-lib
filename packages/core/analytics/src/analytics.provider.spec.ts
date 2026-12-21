import { TestBed } from '@angular/core/testing';

import { ConfigService } from '@igo2/core/config';

import { ANALYTICS_ADAPTERS, AnalyticsAdapter } from './analytics.interface';
import { provideAnalytics } from './analytics.provider';
import { AnalyticsService } from './analytics.service';
import { withMatomo } from './matomo-analytics.provider';
import { withUmami } from './umami-analytics.provider';

describe('provideAnalytics', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    delete (window as Window & { _paq?: unknown[] })._paq;
    document
      .querySelectorAll('script[src*="matomo"]')
      .forEach((script) => script.remove());
    document
      .querySelectorAll('script[data-website-id]')
      .forEach((script) => script.remove());
    delete (
      window as Window & {
        umami?: {
          track: (eventName: string, data?: Record<string, unknown>) => void;
          identify: (uniqueId: string) => void;
        };
      }
    ).umami;
  });

  it('forwards tracking calls to every configured adapter', () => {
    const adapter: AnalyticsAdapter = {
      setUser: vi.fn(),
      trackSearch: vi.fn(),
      trackEvent: vi.fn(),
      trackLayer: vi.fn()
    };

    TestBed.configureTestingModule({
      providers: [
        provideAnalytics({
          providers: [
            {
              provide: ANALYTICS_ADAPTERS,
              useValue: adapter,
              multi: true
            }
          ]
        })
      ]
    });

    const analytics = TestBed.inject(AnalyticsService);
    analytics.setUser(null);
    analytics.trackSearch('parks', 3);
    analytics.trackEvent('tool', 'activate', 'search');
    analytics.trackLayer('layer', 'add', { name: 'parks' });

    expect(adapter.setUser).toHaveBeenCalledWith(null, undefined);
    expect(adapter.trackSearch).toHaveBeenCalledWith('parks', 3);
    expect(adapter.trackEvent).toHaveBeenCalledWith(
      'tool',
      'activate',
      'search'
    );
    expect(adapter.trackLayer).toHaveBeenCalledWith('layer', 'add', {
      name: 'parks'
    });
  });

  it('initializes Matomo from the feature options', () => {
    TestBed.configureTestingModule({
      providers: [
        provideAnalytics(
          withMatomo({
            url: 'https://analytics.example/matomo/',
            id: '42'
          })
        )
      ]
    });

    const analytics = TestBed.inject(AnalyticsService);
    analytics.trackEvent('tool', 'activate', 'search');

    const matomoWindow = window as Window & { _paq?: unknown[] };
    expect(matomoWindow._paq).toContainEqual([
      'setTrackerUrl',
      'https://analytics.example/matomo/matomo.php'
    ]);
    expect(matomoWindow._paq).toContainEqual(['setSiteId', '42']);
    expect(matomoWindow._paq).toContainEqual([
      'trackEvent',
      'tool',
      'activate',
      'search'
    ]);
    expect(
      document.querySelector(
        'script[src="https://analytics.example/matomo/matomo.js"]'
      )
    ).not.toBeNull();
  });

  it('loads Matomo options from ConfigService when available', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getConfig: () => ({
              matomo: {
                url: 'https://analytics.example/matomo.js',
                id: '42'
              }
            })
          }
        },
        provideAnalytics(withMatomo())
      ]
    });

    TestBed.inject(AnalyticsService).trackEvent('tool', 'activate', 'search');

    const matomoWindow = window as Window & { _paq?: unknown[] };
    expect(matomoWindow._paq).toContainEqual([
      'setTrackerUrl',
      'https://analytics.example/matomo.js'
    ]);
    expect(matomoWindow._paq).toContainEqual(['setSiteId', '42']);
    expect(
      document.querySelector(
        'script[src="https://analytics.example/matomo.js"]'
      )
    ).not.toBeNull();
  });

  it('prefers explicit options over ConfigService options', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getConfig: () => ({
              matomo: {
                url: 'https://analytics.example/matomo.js',
                id: 'config-site'
              }
            })
          }
        },
        provideAnalytics(withMatomo({ id: 'explicit-site' }))
      ]
    });

    TestBed.inject(AnalyticsService).trackEvent('tool', 'activate', 'search');

    const matomoWindow = window as Window & { _paq?: unknown[] };
    expect(matomoWindow._paq).toContainEqual(['setSiteId', 'explicit-site']);
  });

  it('does not track when Matomo options are not configured', () => {
    TestBed.configureTestingModule({
      providers: [provideAnalytics(withMatomo())]
    });

    TestBed.inject(AnalyticsService).trackEvent('tool', 'activate', 'search');

    expect((window as Window & { _paq?: unknown[] })._paq).toBeUndefined();
  });

  it('initializes Umami and forwards events after its script loads', () => {
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ConfigService,
          useValue: {
            getConfig: () => ({
              umami: {
                websiteId: 'site-id',
                scriptUrl: 'https://analytics.example/script.js',
                hostUrl: 'https://analytics.example'
              }
            })
          }
        },
        provideAnalytics(withUmami())
      ]
    });

    const analytics = TestBed.inject(AnalyticsService);
    analytics.setUser({ id: 123 });
    analytics.trackSearch('parks', 3);
    analytics.trackEvent('tool', 'activate', 'search');
    analytics.trackLayer('layer', 'add', { name: 'parks' });

    const script = document.querySelector<HTMLScriptElement>(
      'script[data-website-id="site-id"]'
    );
    expect(script?.src).toBe('https://analytics.example/script.js');
    expect(script?.dataset['hostUrl']).toBe('https://analytics.example');

    const tracker = {
      track: vi.fn(),
      identify: vi.fn()
    };
    (
      window as Window & {
        umami?: typeof tracker;
      }
    ).umami = tracker;
    script?.dispatchEvent(new Event('load'));

    expect(tracker.identify).toHaveBeenCalledWith('123');
    expect(tracker.track).toHaveBeenCalledWith('search', {
      term: 'parks',
      nbResults: 3
    });
    expect(tracker.track).toHaveBeenCalledWith('tool:activate', {
      name: 'search'
    });
    expect(tracker.track).toHaveBeenCalledWith('layer:add', {
      parameters: { name: 'parks' }
    });
  });

  it('allows direct Umami options without ConfigService', () => {
    TestBed.configureTestingModule({
      providers: [
        provideAnalytics(
          withUmami({
            websiteId: 'direct-site',
            scriptUrl: 'https://umami.example/script.js'
          })
        )
      ]
    });

    TestBed.inject(AnalyticsService);

    expect(
      document.querySelector<HTMLScriptElement>(
        'script[data-website-id="direct-site"]'
      )?.src
    ).toBe('https://umami.example/script.js');
  });
});
