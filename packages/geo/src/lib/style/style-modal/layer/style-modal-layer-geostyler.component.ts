import {
  CUSTOM_ELEMENTS_SCHEMA,
  Component,
  ViewEncapsulation,
  input
} from '@angular/core';

import Feature from 'ol/Feature';
import { GeoJSONFeatureCollection } from 'ol/format/GeoJSON';
import GeoJSON from 'ol/format/GeoJSON';
import Geometry from 'ol/geom/Geometry';

import 'geostyler-web-components/geostyler-web-component';

import { VectorLayer } from '../../../layer/shared/layers/vector-layer';
import { VectorTileLayer } from '../../../layer/shared/layers/vectortile-layer';
import { GeostylerLayerStyle } from '../../geostyler/geostyler.interface';

@Component({
  selector: 'igo-style-modal-layer-geostyler',
  templateUrl: './style-modal-layer-geostyler.component.html',
  styleUrls: ['./style-modal-layer-geostyler.component.scss'],
  // GeoStyler's Ant modal is portaled to document.body.
  encapsulation: ViewEncapsulation.None,
  schemas: [CUSTOM_ELEMENTS_SCHEMA]
})
export class StyleModalLayerGeostylerComponent {
  readonly layer = input.required<VectorLayer | VectorTileLayer>();
  readonly geostylerStyle = input.required<
    GeostylerLayerStyle['style'] | undefined
  >();

  readonly composition = {
    Style: {
      disableMultiEdit: true
    },
    Renderer: {
      rendererType: 'OpenLayers'
    },
    Rule: {
      amountField: {
        visibility: true
      },
      duplicateField: {
        visibility: false
      },
      actionsField: {
        visibility: true
      }
    }
  };

  onStyleChange(event: Event): void {
    this.layer().style = {
      type: 'Geostyler',
      style: (event as CustomEvent<GeostylerLayerStyle['style']>).detail
    };
  }

  getGeojson(): GeoJSONFeatureCollection {
    const layer = this.layer();
    let olFeatures: Feature<Geometry>[];
    if (layer instanceof VectorLayer) {
      olFeatures = layer.ol.getSource()?.getFeatures() ?? [];
    } else {
      const extent = layer.map?.viewController.getExtent();
      olFeatures = extent ? layer.ol.getFeaturesInExtent(extent) : [];
    }

    const sanitizedFeatures = olFeatures.map((olFeature) => {
      const keys = olFeature
        .getKeys()
        .filter((key: string) => !key.startsWith('_'));
      const properties = keys.reduce(
        (acc: Record<string, unknown>, key: string) => {
          acc[key] = olFeature.get(key);
          return acc;
        },
        { geometry: olFeature.getGeometry() }
      );
      return new Feature(properties);
    });

    return new GeoJSON().writeFeaturesObject(sanitizedFeatures, {
      dataProjection: 'EPSG:4326',
      featureProjection: layer.map?.projectionCode
    });
  }
}
