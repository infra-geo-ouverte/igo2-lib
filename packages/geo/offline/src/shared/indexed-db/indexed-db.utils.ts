import { IDBPDatabase, openDB } from 'idb';

import { IgoDBSchema } from './indexed-db.interface';

const DB_VERSION = 2;

export function createIndexedDb(): Promise<IDBPDatabase<IgoDBSchema>> {
  return openDB<IgoDBSchema>('igo2DB', DB_VERSION, {
    async upgrade(db, oldVersion, _newVersion, transaction) {
      if (oldVersion < 1) {
        const geoDataStore = db.createObjectStore('geoData', {
          keyPath: 'url',
          autoIncrement: false
        });
        geoDataStore.createIndex('regionIDs-idx', 'regionIDs', {
          unique: false,
          multiEntry: true
        });
        db.createObjectStore('layerData', {
          keyPath: 'layerId',
          autoIncrement: false
        });
        return;
      }

      if (oldVersion < 2) {
        // v2: an entry can belong to multiple regions (regionID -> regionIDs)
        const geoDataStore = transaction.objectStore('geoData');
        geoDataStore.deleteIndex('regionID-idx' as never);
        geoDataStore.createIndex('regionIDs-idx', 'regionIDs', {
          unique: false,
          multiEntry: true
        });

        let cursor = await geoDataStore.openCursor();
        while (cursor) {
          const { regionID, ...data } = cursor.value as unknown as {
            regionID?: string | number;
          } & Record<string, unknown>;
          await cursor.update({
            ...data,
            regionIDs: regionID === undefined ? [] : [String(regionID)]
          } as never);
          cursor = await cursor.continue();
        }
      }
    }
  });
}
