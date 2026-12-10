import { IXhrInterceptor } from '@igo2/core/auth';

import VectorTile from 'ol/VectorTile';
import { Extent } from 'ol/extent';
import FeatureFormat from 'ol/format/Feature';
import olLayerVectorTile from 'ol/layer/VectorTile';
import { Projection } from 'ol/proj';
import olSourceVectorTile from 'ol/source/VectorTile';

import { Feature } from 'ol';
import { BehaviorSubject } from 'rxjs/internal/BehaviorSubject';

import { Legend } from '../../../datasource/shared/datasources/datasource.interface';
import { MVTDataSource } from '../../../datasource/shared/datasources/mvt-datasource';
import type { MapBase } from '../../../map/shared/map.abstract';
import { AnyStyle } from '../../../style/shared';
import { isAnyOlStyle } from '../../../style/shared/style-ol.utils';
import { TileWatcher } from '../../utils/tile-watcher';
import { Layer } from './layer';
import { LayerType } from './layer.interface';
import { VectorTileLayerOptions } from './vectortile-layer.interface';

export class VectorTileLayer extends Layer {
  type: LayerType = 'vector';
  declare public dataSource: MVTDataSource;
  declare public options: VectorTileLayerOptions;
  declare public ol: olLayerVectorTile;

  private watcher: TileWatcher;

  get style(): AnyStyle | undefined {
    return this._style$.getValue();
  }
  set style(value: AnyStyle | undefined) {
    this._style$.next(value);
    this.setStyle(value);
  }
  private _style$ = new BehaviorSubject<AnyStyle | undefined>(undefined);
  public readonly style$ = this._style$.asObservable();

  constructor(options: VectorTileLayerOptions) {
    super(options);
    this.watcher = new TileWatcher(this);
    this.status$ = this.watcher.status$;
    this.style = this.options.style;
  }

  async getLegend(value: AnyStyle): Promise<Legend[] | undefined> {
    const styleLegend = await this.styleService?.getLegend(value);
    if (styleLegend) {
      return [
        {
          html: styleLegend
        }
      ];
    }

    return this.dataSource.getLegend();
  }

  protected createOlLayer(): olLayerVectorTile {
    const olOptions = Object.assign({}, this.options, {
      source: this.options.source!.ol as olSourceVectorTile
    });
    const layerStyle = this.options.style;
    const isOlStyle = isAnyOlStyle(layerStyle);
    const vectorTile = new olLayerVectorTile({
      ...olOptions,
      style: isOlStyle ? layerStyle : undefined
    });
    const vectorTileSource = vectorTile.getSource() as olSourceVectorTile;

    vectorTileSource.setTileLoadFunction((async (
      tile: VectorTile<Feature>,
      url: string
    ) => {
      const loader = this.customLoader(
        url,
        tile.getFormat(),
        this.xhrInterceptor,
        tile.onLoad.bind(tile)
      );
      if (loader) {
        tile.setLoader(loader);
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    }) as any);

    return vectorTile;
  }

  private async setStyle(value: AnyStyle | undefined): Promise<void> {
    this.options.style = value;
    if (!value) {
      this.ol.setStyle(undefined);
    } else if (this.styleService) {
      const olStyle = await this.styleService.getStyle(value, this.ol);
      this.ol.setStyle(olStyle);
    } else if (isAnyOlStyle(value)) {
      this.ol.setStyle(value);
    }
    // else: no service and non-OL style — silently ignore
  }

  /**
   * Custom loader for vector tile layer. Modified from the loadFeaturesXhr function in ol\featureloader.js
   * @internal
   * @param url the url string or function to retrieve the data
   * @param format the format of the tile
   * @param interceptor the interceptor of the data
   * @param success On success event action to trigger
   * @param failure On failure event action to trigger TODO
   */

  private customLoader(
    url:
      | string
      | ((
          extent: Extent,
          resolution: number,
          projection: Projection
        ) => string),
    format: FeatureFormat,
    interceptor: IXhrInterceptor | null,
    success: any,
    failure?: any
  ) {
    return async (
      extent: Extent,
      resolution: number,
      projection: Projection
    ) => {
      try {
        const xhr = new XMLHttpRequest();
        let modifiedUrl: string;
        if (typeof url !== 'function') {
          modifiedUrl = url;
          const alteredUrlWithKeyAuth = interceptor?.alterUrlWithKeyAuth(url);
          if (alteredUrlWithKeyAuth) {
            modifiedUrl = alteredUrlWithKeyAuth;
          }
        } else {
          modifiedUrl = url(extent, resolution, projection);
        }
        const prepared = await interceptor?.prepareXhr?.(modifiedUrl);
        if (prepared === false) {
          failure?.call(this);
          return [];
        }

        xhr.open('GET', modifiedUrl);
        interceptor?.interceptXhr(xhr, modifiedUrl);

        if (format.getType() === 'arraybuffer') {
          xhr.responseType = 'arraybuffer';
        }
        return await new Promise<Feature[]>((resolve, reject) => {
          xhr.onload = () => {
            try {
              if (!xhr.status || (xhr.status >= 200 && xhr.status < 300)) {
                const type = format.getType();
                let source;
                if (type === 'json' || type === 'text') {
                  source = xhr.responseText;
                } else if (type === 'xml') {
                  source = xhr.responseXML;
                  if (!source) {
                    source = new DOMParser().parseFromString(
                      xhr.responseText,
                      'application/xml'
                    );
                  }
                } else if (type === 'arraybuffer') {
                  source = xhr.response;
                }
                if (source) {
                  const features = format.readFeatures(source, {
                    extent,
                    featureProjection: projection
                  });
                  success.call(this, features, format.readProjection(source));
                  resolve(features);
                } else {
                  reject();
                }
              } else {
                reject();
              }
            } catch (error) {
              reject(error);
            }
          };
          xhr.onerror = () => reject();
          xhr.send();
        });
      } catch {
        failure?.call(this);
        return [];
      }
    };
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
