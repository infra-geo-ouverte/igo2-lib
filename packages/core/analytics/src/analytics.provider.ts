import {
  EnvironmentProviders,
  Provider,
  makeEnvironmentProviders
} from '@angular/core';

import { AnalyticsFeature } from './analytics.interface';

export function provideAnalytics(
  ...features: AnalyticsFeature[]
): EnvironmentProviders {
  const providers: Provider[] = [];

  for (const feature of features) {
    providers.push(...feature.providers);
  }

  return makeEnvironmentProviders(providers);
}
