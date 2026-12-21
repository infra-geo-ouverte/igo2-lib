import { Injectable, inject } from '@angular/core';

import JSZip from 'jszip';
import {
  BehaviorSubject,
  Observable,
  ReplaySubject,
  Subject,
  firstValueFrom,
  from,
  map,
  of,
  switchMap,
  tap
} from 'rxjs';

import { GeoDB, InsertSourceInsertDBEnum } from '../geo';
import {
  DevicePackageInfo,
  DevicePackageStatus,
  FileMetadata,
  PackageInfo,
  PackageMetadata
} from './package-info.interface';

@Injectable({
  providedIn: 'root'
})
export class PackageStoreService {
  private readonly MAX_WORKERS = 500;
  private readonly DOWNLOADED_PACKAGE_METADATA_STORE =
    'downloadedPackageMetadata';

  private geoDb = inject(GeoDB);

  private devicePackagesSub = new BehaviorSubject<DevicePackageInfo[]>([]);
  private cancelDone$: Subject<void> | undefined;

  get devicePackages$(): Observable<DevicePackageInfo[]> {
    return this.devicePackagesSub;
  }

  get devicePackages(): DevicePackageInfo[] {
    return this.devicePackagesSub.value;
  }

  private get isCancelingInstallation() {
    return !!this.cancelDone$;
  }

  constructor() {
    this.actualizedDevicePackages();
  }

  private getPackagesByStatus(status: DevicePackageStatus) {
    const packages = this.getDevicePackages();
    return packages.filter((p) => p.status === status);
  }

  getDeletingPackages() {
    return this.getPackagesByStatus(DevicePackageStatus.DELETING);
  }

  getDownloadingPackages() {
    return this.getPackagesByStatus(DevicePackageStatus.DOWNLOADING);
  }

  getInstallingPackages() {
    return this.getPackagesByStatus(DevicePackageStatus.INSTALLING);
  }

  private isPackageOnDevice(packageTitle: string) {
    const packages = this.getDevicePackages();
    return !!packages.find((p) => packageTitle === p.title);
  }

  private actualizedDevicePackages() {
    const devicePackages: DevicePackageInfo[] = this.getDevicePackages();
    this.devicePackagesSub.next(devicePackages);
  }

  private getDevicePackages(): DevicePackageInfo[] {
    const packages: DevicePackageInfo[] = JSON.parse(
      localStorage.getItem(this.DOWNLOADED_PACKAGE_METADATA_STORE) ?? '[]'
    );

    packages.forEach((devicePackage) => {
      devicePackage.expiration = new Date(devicePackage.expiration);
    });
    return packages;
  }

  private setDevicePackages(downloaded: DevicePackageInfo[]) {
    localStorage.setItem(
      this.DOWNLOADED_PACKAGE_METADATA_STORE,
      JSON.stringify(downloaded)
    );
  }

  private addDevicePackage(devicePackage: DevicePackageInfo) {
    const devicePackages: DevicePackageInfo[] = this.getDevicePackages();
    devicePackages.push(devicePackage);

    this.setDevicePackages(devicePackages);
    this.actualizedDevicePackages();
  }

  private removeDevicePackage(packageTitle: string) {
    const devicePackages: DevicePackageInfo[] = this.getDevicePackages();
    const index = devicePackages.findIndex(({ title }) => {
      return title === packageTitle;
    });

    if (index === -1) {
      this.actualizedDevicePackages();
      return;
    }

    devicePackages.splice(index, 1);

    this.setDevicePackages(devicePackages);
    this.actualizedDevicePackages();
  }

  private loadTileIntoGeoDB(tile: Blob, url: string, packageTitle: string) {
    const insertEvent = `${packageTitle} | ${InsertSourceInsertDBEnum.User}`;
    return this.geoDb.update(
      url,
      packageTitle,
      tile,
      InsertSourceInsertDBEnum.User,
      insertEvent
    );
  }

  private async readMetadata(zip: JSZip): Promise<PackageMetadata> {
    const metadataFile = zip.file('metadata.json');
    if (!metadataFile) {
      throw new Error('Invalid package: metadata.json is missing');
    }
    return JSON.parse(await metadataFile.async('string'));
  }

  resumeUnpackingPackage(packageZip: Blob): Observable<number> {
    const zip$ = from(JSZip.loadAsync(packageZip));
    const progress$ = zip$.pipe(
      switchMap((zip) => from(this.readMetadata(zip))),
      switchMap((metadata) => {
        return this.geoDb.getRegionByID(metadata.title);
      }),
      map((data) => new Set(data.map(({ url }) => url) as string[])),
      switchMap((urls) => {
        return this.internalUnpack(packageZip, ({ url }) => {
          return !urls.has(url);
        });
      })
    );
    return progress$;
  }

  unpackPackage(packageZip: Blob): Observable<number> {
    return this.internalUnpack(packageZip);
  }

  private internalUnpack(
    packageZip: Blob,
    fileFilter = (file: FileMetadata) => true
  ) {
    const progress$ = new Subject<number>();

    const zip$ = from(JSZip.loadAsync(packageZip));
    zip$.subscribe(async (zip) => {
      const metadata = await this.readMetadata(zip);

      this.updatePackageStatus(metadata, DevicePackageStatus.INSTALLING);

      const { title } = metadata;

      const data = zip.folder('data');
      if (!data) {
        throw new Error('Invalid package: data folder is missing');
      }

      const files = metadata.files.filter(fileFilter);

      let nDone = metadata.files.length - files.length;
      const loadFileIntoDB = async (file: FileMetadata) => {
        const entry = data.file(file.fileName);
        if (!entry) {
          throw new Error(`Invalid package: ${file.fileName} is missing`);
        }
        const fileData = await entry.async('blob');
        await firstValueFrom(this.loadTileIntoGeoDB(fileData, file.url, title));
        ++nDone;
        const progress = nDone / metadata.files.length;
        progress$.next(progress);
      };

      let activeLoading = [];
      for (const file of files) {
        if (this.isCancelingInstallation) {
          this.afterInstallationCancel();
          progress$.complete();
          return;
        }

        const done = loadFileIntoDB(file);
        activeLoading.push(done);
        if (activeLoading.length <= this.MAX_WORKERS) {
          continue;
        }

        await Promise.all(activeLoading);

        activeLoading = [];
      }

      this.updatePackageStatus(metadata, DevicePackageStatus.INSTALLED);

      progress$.next(1.0);
      progress$.complete();
    });

    return progress$;
  }

  deletePackage(packageInfo: PackageInfo): Observable<void> {
    if (!this.isPackageOnDevice(packageInfo.title)) {
      return of();
    }

    this.updatePackageStatus(packageInfo, DevicePackageStatus.DELETING);

    const { title } = packageInfo;
    // replayed so several consumers can subscribe without re-running the deletion
    const done$ = new ReplaySubject<void>(1);
    this.geoDb
      .deleteByRegionID(title)
      .pipe(tap(() => this.removeDevicePackage(title)))
      .subscribe(done$);
    return done$;
  }

  updatePackageStatus(info: PackageInfo, status: DevicePackageStatus) {
    const { id } = info;

    const devicePackages = this.getDevicePackages();
    const devicePackage = devicePackages.find((p) => p.id === id);
    if (devicePackage && devicePackage.title !== info.title) {
      throw Error(
        'Package discrepancy: two package has the same id but not the same title'
      );
    }

    if (devicePackage) {
      devicePackage.status = status;
    } else if (status === DevicePackageStatus.DOWNLOADING) {
      devicePackages.push({ ...info, status });
    }

    this.setDevicePackages(devicePackages);
    this.actualizedDevicePackages();
  }

  cancelInstallation(): Subject<void> {
    if (this.cancelDone$) {
      return this.cancelDone$;
    }
    this.cancelDone$ = new Subject();
    return this.cancelDone$;
  }

  private afterInstallationCancel() {
    this.cancelDone$?.next();
    this.cancelDone$?.complete();
    this.cancelDone$ = undefined;
  }
}
