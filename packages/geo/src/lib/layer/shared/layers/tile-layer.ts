import { inject } from '@angular/core';

import { IXhrInterceptor } from '@igo2/core/auth';

import Tile from 'ol/Tile';
import TileState from 'ol/TileState';
import olLayerTile from 'ol/layer/Tile';
import olSourceTile from 'ol/source/Tile';

import { first } from 'rxjs';

import { CartoDataSource } from '../../../datasource/shared/datasources/carto-datasource';
import { OSMDataSource } from '../../../datasource/shared/datasources/osm-datasource';
import { TileArcGISRestDataSource } from '../../../datasource/shared/datasources/tilearcgisrest-datasource';
import { TileDebugDataSource } from '../../../datasource/shared/datasources/tiledebug-datasource';
import { WMTSDataSource } from '../../../datasource/shared/datasources/wmts-datasource';
import { XYZDataSource } from '../../../datasource/shared/datasources/xyz-datasource';
import type { MapBase } from '../../../map/shared/map.abstract';
import { TileWatcher } from '../../utils/tile-watcher';
import { TILE_LOADER } from '../tile-loader.interface';
import { Layer } from './layer';
import { LayerType } from './layer.interface';
import { TileLayerOptions } from './tile-layer.interface';

export class TileLayer extends Layer {
  type: LayerType = 'raster';
  declare public dataSource:
    | OSMDataSource
    | WMTSDataSource
    | XYZDataSource
    | TileDebugDataSource
    | CartoDataSource
    | TileArcGISRestDataSource;
  declare public options: TileLayerOptions;
  declare public ol: olLayerTile<olSourceTile>;

  private watcher: TileWatcher;
  private tileLoader = inject(TILE_LOADER, { optional: true });

  constructor(options: TileLayerOptions) {
    super(options);

    this.watcher = new TileWatcher(this);
    this.status$ = this.watcher.status$;
  }

  protected createOlLayer(): olLayerTile<olSourceTile> {
    const olOptions = Object.assign({}, this.options, {
      source: this.options.source!.ol
    });
    const tileLayer = new olLayerTile(olOptions);
    const tileSource = tileLayer.getSource();
    if (tileSource !== null && 'setTileLoadFunction' in tileSource) {
      tileSource.setTileLoadFunction((tile: Tile, url: string) => {
        this.customLoader(tile, url, this.xhrInterceptor);
      });
    }

    return tileLayer;
  }

  /**
   * Custom loader for tile layer.
   * @internal
   * @param tile the current tile
   * @param url the url string or function to retrieve the data
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  customLoader(tile: any, url: string, interceptor?: IXhrInterceptor | null) {
    if (/^data:[\w/.-]+;\w+,/.test(url)) {
      tile.getImage().src = url;
      return;
    }

    const alteredUrlWithKeyAuth = interceptor?.alterUrlWithKeyAuth(url);
    let modifiedUrl = url;
    if (alteredUrlWithKeyAuth) {
      modifiedUrl = alteredUrlWithKeyAuth;
    }

    if (!this.tileLoader) {
      tile.getImage().src = modifiedUrl;
      return;
    }

    this.tileLoader
      .load(modifiedUrl)
      .pipe(first())
      .subscribe((blob) => {
        // https://openlayers.org/en/latest/apidoc/module-ol_Tile.html#~LoadFunction
        if (!blob) {
          tile.setState(TileState.ERROR);
          return;
        }
        const imageUrl = URL.createObjectURL(blob);
        const image = tile.getImage();
        image.onload = () => URL.revokeObjectURL(imageUrl);
        image.src = imageUrl;
      });
  }

  public init(map: MapBase | undefined) {
    if (map === undefined) {
      this.watcher.unsubscribe();
      return;
    } else {
      this.watcher.subscribe(() => void 1);
    }
    super.init(map);
  }

  remove(): void {
    this.watcher.unsubscribe();
    super.remove();
  }
}
