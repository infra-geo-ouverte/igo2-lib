import { TestBed } from '@angular/core/testing';

import { ConfigService } from '@igo2/core/config';

import { provideAnalytics } from './analytics.provider';
import { AnalyticsService } from './analytics.service';
import { withMatomo } from './matomo-analytics.provider';

describe('withMatomo', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    delete (window as Window & { _paq?: unknown[] })._paq;
    document
      .querySelectorAll('script[src*="matomo"]')
      .forEach((script) => script.remove());
  });

  it('initializes Matomo from the feature options', () => {
    TestBed.configureTestingModule({
      providers: [
        provideAnalytics(
          withMatomo({
            scriptUrl: 'https://analytics.example/matomo.js',
            trackerUrl: 'https://analytics.example/Visiteur.php',
            siteId: '42'
          })
        )
      ]
    });

    const analytics = TestBed.inject(AnalyticsService);
    analytics.trackEvent('tool', 'activate', 'search');

    const matomoWindow = window as Window & { _paq?: unknown[] };
    expect(matomoWindow._paq).toContainEqual([
      'setTrackerUrl',
      'https://analytics.example/Visiteur.php'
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
        'script[src="https://analytics.example/matomo.js"]'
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
                scriptUrl: 'https://analytics.example/matomo.js',
                trackerUrl: 'https://analytics.example/Visiteur.php',
                siteId: '42'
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
      'https://analytics.example/Visiteur.php'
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
                scriptUrl: 'https://analytics.example/matomo.js',
                trackerUrl: 'https://analytics.example/Visiteur.php',
                siteId: 'config-site'
              }
            })
          }
        },
        provideAnalytics(withMatomo({ siteId: 'explicit-site' }))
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
});
