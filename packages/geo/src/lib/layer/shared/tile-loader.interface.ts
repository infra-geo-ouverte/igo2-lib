import { InjectionToken } from '@angular/core';

import { Observable } from 'rxjs';

export interface TileLoader {
  /** Emits the tile data, or a falsy value when it can't be retrieved. */
  load(url: string): Observable<Blob | null | undefined>;
}

export const TILE_LOADER = new InjectionToken<TileLoader>('TILE_LOADER');
