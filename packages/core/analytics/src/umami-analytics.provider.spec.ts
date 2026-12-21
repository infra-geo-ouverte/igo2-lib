import { TestBed } from '@angular/core/testing';

import { ConfigService } from '@igo2/core/config';

import { provideAnalytics } from './analytics.provider';
import { AnalyticsService } from './analytics.service';
import { withUmami } from './umami-analytics.provider';

describe('withUmami', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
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
