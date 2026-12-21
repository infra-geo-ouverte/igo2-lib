import { CompressedData, Compression } from '@igo2/utils';

import { IDBPDatabase } from 'idb';
import {
  Observable,
  concatMap,
  first,
  from,
  map,
  mergeMap,
  of,
  switchMap
} from 'rxjs';

import { IgoDBSchema } from '../shared/indexed-db/indexed-db.interface';
import { createIndexedDb } from '../shared/indexed-db/indexed-db.utils';
import { InsertSourceInsertDBEnum } from './geo-data.enums';
import { GeoDBData } from './geo-data.interface';

export class GeoDB {
  private db$: Observable<IDBPDatabase<IgoDBSchema>>;
  private compression = new Compression();

  constructor() {
    this.db$ = from(createIndexedDb());
  }

  /**
   * Only blob can be compressed
   * @param url
   * @param regionID
   * @param object object to handle
   * @param insertSource type of event user or system
   * @param insertEvent Name of the event where the insert has been triggered
   * @returns
   */
  update(
    url: string,
    regionID: string,
    object: object | Blob,
    insertSource: InsertSourceInsertDBEnum,
    insertEvent: string
  ): Observable<GeoDBData> {
    const object$ = (
      object instanceof Blob
        ? this.compression.compressBlob(object)
        : of(object)
    ) as Observable<object | CompressedData>;
    const compress = object instanceof Blob ? true : false;

    return object$.pipe(
      first(),
      switchMap((object) =>
        this.getGeoDBData(url).pipe(
          concatMap((existing) => {
            const regionIDs = existing?.regionIDs ?? [];
            const geoDBData = {
              url,
              regionIDs: regionIDs.includes(regionID)
                ? regionIDs
                : [...regionIDs, regionID],
              object,
              compressed: compress,
              insertSource,
              insertEvent
            } satisfies GeoDBData;

            if (!existing) {
              return this.add(geoDBData);
            }
            if (
              existing.regionIDs?.includes(regionID) &&
              existing.insertEvent === insertEvent
            ) {
              return of(existing);
            }
            return this.put(geoDBData);
          })
        )
      )
    );
  }

  add(geoDBData: GeoDBData): Observable<GeoDBData> {
    return this.db$.pipe(
      switchMap((db) =>
        from(db?.add('geoData', geoDBData)).pipe(map(() => geoDBData))
      )
    );
  }

  put(geoDBData: GeoDBData): Observable<GeoDBData> {
    return this.db$.pipe(
      switchMap((db) =>
        from(db?.put('geoData', geoDBData)).pipe(map(() => geoDBData))
      )
    );
  }

  getGeoDBData(url: string): Observable<GeoDBData | undefined> {
    return this.db$.pipe(switchMap((db) => from(db?.get('geoData', url))));
  }

  get(url: string): Observable<object | Blob> {
    return this.getGeoDBData(url).pipe(
      mergeMap((data) => {
        const rObj = !data?.compressed
          ? data?.object
          : this.compression.decompressBlob(data?.object as CompressedData);
        return of(rObj as object | Blob);
      })
    );
  }

  delete(key: string): Observable<object> {
    return this.db$.pipe(
      switchMap((db) => from(db?.delete('geoData', key))),
      map(() => {
        {
          return { key };
        }
      })
    );
  }

  getRegionCountByID(id: string): Observable<number> {
    return this.getRegionByID(id).pipe(map((datas) => datas.length));
  }

  getRegionByID(id: string): Observable<GeoDBData[]> {
    if (!id) {
      return of([]);
    }
    const IDBKey: IDBKeyRange = IDBKeyRange.only(id);
    return this.db$.pipe(
      switchMap((db) =>
        from(db.getAllFromIndex('geoData', 'regionIDs-idx', IDBKey))
      )
    );
  }

  /**
   * Remove the region from every entry referencing it. An entry is deleted
   * only when no other region uses it.
   */
  deleteByRegionID(id: string): Observable<void> {
    if (!id) {
      return of(undefined);
    }
    return this.db$.pipe(
      switchMap((db) =>
        this.getRegionByID(id).pipe(
          switchMap((datas) => {
            const tx = db.transaction('geoData', 'readwrite');
            const operations: Promise<unknown>[] = datas.map((data) => {
              const regionIDs = data.regionIDs.filter((r) => r !== id);
              return regionIDs.length
                ? tx.store.put({ ...data, regionIDs })
                : tx.store.delete(data.url);
            });
            return from(Promise.all([...operations, tx.done]));
          })
        )
      ),
      map(() => undefined)
    );
  }
}
