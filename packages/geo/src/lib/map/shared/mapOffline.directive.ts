import { AfterViewInit, Directive, inject } from '@angular/core';

import { MessageService } from '@igo2/core/message';
import { NetworkService } from '@igo2/core/network';
import { SubjectStatus } from '@igo2/utils';

import { combineLatest, filter } from 'rxjs';

import { XYZDataSourceOptions } from '../../datasource';
import { DataSourceOptions } from '../../datasource/shared/datasources/datasource.interface';
import {
  AnyLayer,
  OFFLINE_PACKAGES,
  TileLayer,
  isLayerGroup
} from '../../layer';
import { MapBrowserComponent } from '../map-browser/map-browser.component';
import { IgoMap } from './map';

interface OfflinableSourceOptions extends DataSourceOptions {
  pathOffline?: string;
}

@Directive({
  selector: '[igoMapOffline]'
})
export class MapOfflineDirective implements AfterViewInit {
  private networkService = inject(NetworkService);
  private messageService = inject(MessageService);
  private offlinePackages = inject(OFFLINE_PACKAGES, { optional: true });

  private component: MapBrowserComponent;

  get map(): IgoMap {
    return this.component.map()!;
  }

  private previousMessageId?: number;

  constructor() {
    const component = inject(MapBrowserComponent);

    this.component = component;
  }

  ngAfterViewInit() {
    const initialOnline = window.navigator.onLine;
    this.map.forcedOffline$.subscribe((forcedOffline: boolean) => {
      const online = window.navigator.onLine;
      // prevent first online message if no state change.
      if (initialOnline && initialOnline === online && !forcedOffline) {
        return;
      }
      if (this.previousMessageId) {
        this.messageService.remove(this.previousMessageId);
      }
      if (!forcedOffline && online) {
        const messageObj = this.messageService.info(
          'igo.geo.network.online.message',
          'igo.geo.network.online.title'
        );
        this.previousMessageId = messageObj.toastId;
      } else if (forcedOffline) {
        const messageObj = this.messageService.info(
          'igo.geo.network.offline.message',
          'igo.geo.network.offline.title'
        );
        this.previousMessageId = messageObj.toastId;
      }
    });

    combineLatest([
      this.networkService.currentState(),
      this.map.forcedOffline$,
      this.map.status$.pipe(filter((status) => status === SubjectStatus.Done))
    ]).subscribe((bunch) => {
      const online = bunch[0].connection;
      const forcedOffline = bunch[1];
      this.handleLayersOnlineState(
        online,
        forcedOffline,
        this.map.layerController.all
      );
    });
  }

  private handleNonOfflinableLayerResolution(
    online: boolean,
    forcedOffline: boolean,
    layer: AnyLayer
  ) {
    if (!online || forcedOffline) {
      layer.maxResolution = 0;
    } else if (online || !forcedOffline) {
      layer.maxResolution = layer.options.maxResolution || Infinity;
    }
  }

  private isDownloadedPackage(layer: AnyLayer): boolean {
    if (!this.offlinePackages || !(layer instanceof TileLayer)) {
      return false;
    }
    const sourceOptions = layer.options.sourceOptions;
    if (sourceOptions?.type !== 'xyz') {
      return false;
    }
    const url = (sourceOptions as XYZDataSourceOptions).url;
    return !!url && this.offlinePackages.isLayerDownloaded(url);
  }

  private handleLayersOnlineState(
    online: boolean,
    forcedOffline: boolean,
    layers: AnyLayer[]
  ) {
    layers.forEach((layer) => {
      if (isLayerGroup(layer)) {
        return;
      }
      let offlinableByUrlSourceOptions;
      if (layer.isIgoInternalLayer) {
        return;
      }
      // detect if layer/source are offlinable by url/pathOffline properties
      if (
        (layer.options.sourceOptions as OfflinableSourceOptions)?.pathOffline
      ) {
        offlinableByUrlSourceOptions = layer.options.sourceOptions;
      }

      if (this.isDownloadedPackage(layer)) {
        return;
      }

      if (offlinableByUrlSourceOptions) {
        const type = offlinableByUrlSourceOptions.type;
        if (type === 'mvt') {
          layer.ol.getSource()?.refresh();
        }
        if (!online || forcedOffline) {
          if (type && ['vector', 'cluster'].includes(type)) {
            return;
          }
          (layer.ol.getSource() as any).setUrl(
            (offlinableByUrlSourceOptions as any).pathOffline
          );
        } else if (!online || !forcedOffline) {
          if (['vector', 'cluster'].includes(type!)) {
            return;
          }
          (layer.ol.getSource() as any).setUrl(
            offlinableByUrlSourceOptions.url!
          );
        } else {
          this.handleNonOfflinableLayerResolution(online, forcedOffline, layer);
        }
      } else {
        // FOR ALL NON OFFLINABLE SOURCE (i.e. EXCEPT PREVIOUS);
        this.handleNonOfflinableLayerResolution(online, forcedOffline, layer);
        return;
      }
    });
  }
}
