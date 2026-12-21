import { Injectable, inject } from '@angular/core';

import { ANALYTICS_ADAPTERS, AnalyticsBaseUser } from './analytics.interface';

@Injectable({
  providedIn: 'root'
})
export class AnalyticsService {
  private readonly adapters =
    inject(ANALYTICS_ADAPTERS, { optional: true }) ?? [];

  /**
   * Pass `null` to unset the user.
   */
  public setUser(user: AnalyticsBaseUser | null, profils?: string[]): void {
    for (const adapter of this.adapters) {
      adapter.setUser(user, profils);
    }
  }

  public trackSearch(term: string, nbResults: number): void {
    for (const adapter of this.adapters) {
      adapter.trackSearch(term, nbResults);
    }
  }

  public trackEvent(category: string, action: string, name: string): void {
    for (const adapter of this.adapters) {
      adapter.trackEvent(category, action, name);
    }
  }

  /**
   * Function that tracks layers added to the map
   */
  public trackLayer(
    category: string,
    action: string,
    parameters: unknown
  ): void {
    for (const adapter of this.adapters) {
      adapter.trackLayer(category, action, parameters);
    }
  }
}
