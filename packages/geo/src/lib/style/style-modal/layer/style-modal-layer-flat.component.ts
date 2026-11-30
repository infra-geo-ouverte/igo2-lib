import { KeyValuePipe } from '@angular/common';
import { Component, OnInit, inject, input } from '@angular/core';
import {
  ReactiveFormsModule,
  UntypedFormBuilder,
  UntypedFormGroup
} from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { ColorPickerFormFieldComponent } from '@igo2/common/color';
import { IgoLanguageModule } from '@igo2/core/language';

import Feature from 'ol/Feature';
import { asArray as ColorAsArray, toString } from 'ol/color';
import Geometry, { Type } from 'ol/geom/Geometry';
import { FlatStyle } from 'ol/style/flat';

import { VectorLayer } from '../../../layer/shared/layers/vector-layer';
import { VectorTileLayer } from '../../../layer/shared/layers/vectortile-layer';
import { StyleModalLayerData } from '../shared/style-modal.interface';

@Component({
  selector: 'igo-style-modal-layer-flat',
  templateUrl: './style-modal-layer-flat.component.html',
  styleUrls: ['./style-modal-layer-flat.component.scss'],
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    ColorPickerFormFieldComponent,
    IgoLanguageModule,
    MatInputModule,
    MatSelectModule,
    KeyValuePipe
  ]
})
export class StyleModalLayerFlatComponent implements OnInit {
  readonly layer = input.required<VectorLayer | VectorTileLayer>();

  private readonly formBuilder = inject(UntypedFormBuilder);
  readonly geometryTypes = new Map<Type, number>();
  readonly featuresProperties = new Map<string, number>();
  mostFrequentGeometryType!: Type;
  form!: UntypedFormGroup;

  showForm = {
    fill: true,
    stroke: true,
    width: true,
    fields: true,
    radius: false
  };

  private readonly defaultValues: StyleModalLayerData = {
    fillColor: 'rgba(255,255,255,0.4)',
    strokeColor: 'rgba(143,7,7,1)',
    strokeWidth: 3,
    field: '_mapTitle',
    radius: 3
  };

  ngOnInit(): void {
    this.computeInfoFromFeatures(this.getFeatures());
    this.buildForm();
  }

  private getFeatures(): Feature<Geometry>[] {
    const layer = this.layer();
    if (layer instanceof VectorLayer) {
      return layer.ol.getSource()?.getFeatures() ?? [];
    }

    const extent = layer.map?.viewController.getExtent();
    return extent ? layer.ol.getFeaturesInExtent(extent) : [];
  }

  private computeInfoFromFeatures(olFeatures: Feature<Geometry>[]): void {
    olFeatures.forEach((olFeature) => {
      const type = olFeature.getGeometry()?.getType();
      if (type) {
        const current = this.geometryTypes.get(type) ?? 0;
        this.geometryTypes.set(type, current + 1);
      }
      const properties = olFeature.getProperties();
      Object.keys(properties).forEach((propName) => {
        if (propName === 'geometry' || propName.startsWith('_')) return;
        const currentPropCount = this.featuresProperties.get(propName) ?? 0;
        this.featuresProperties.set(propName, currentPropCount + 1);
      });
    });

    let maxCount = 0;
    this.geometryTypes.forEach((count, type) => {
      if (count > maxCount) {
        maxCount = count;
        this.mostFrequentGeometryType = type;
      }
    });
    switch (this.mostFrequentGeometryType) {
      case 'Point':
      case 'MultiPoint':
      case 'Circle':
        this.showForm = {
          fill: true,
          stroke: true,
          width: true,
          fields: true,
          radius: true
        };
        break;
      case 'Polygon':
      case 'MultiPolygon':
        this.showForm = {
          fill: true,
          stroke: true,
          width: true,
          fields: true,
          radius: false
        };
        break;
      case 'LineString':
      case 'MultiLineString':
        this.showForm = {
          fill: false,
          stroke: true,
          width: true,
          fields: true,
          radius: false
        };
        break;
      default:
        break;
    }
  }

  private buildForm(): void {
    const initialValues = Object.assign(
      {},
      this.defaultValues,
      this.getInputsFromLayerFlatStyle()
    );
    this.form = this.formBuilder.group({
      fillColor: [initialValues.fillColor],
      strokeColor: [initialValues.strokeColor],
      strokeWidth: [initialValues.strokeWidth],
      field: [initialValues.field],
      radius: [initialValues.radius]
    });

    this.form.valueChanges.subscribe((values) =>
      this.setLayerFlatStyle(values)
    );
  }

  private getInputsFromLayerFlatStyle(): StyleModalLayerData {
    const olFlatStyle: FlatStyle = this.layer().style as FlatStyle;
    const values: StyleModalLayerData = {
      field: this.extractPropertyName(olFlatStyle['text-value'])
    };

    switch (this.mostFrequentGeometryType) {
      case 'Point':
      case 'MultiPoint':
      case 'Circle':
        Object.assign(values, {
          fillColor:
            olFlatStyle['circle-fill-color'] !== undefined
              ? toString(ColorAsArray(olFlatStyle['circle-fill-color']))
              : this.defaultValues.fillColor,
          strokeColor:
            olFlatStyle['circle-stroke-color'] !== undefined
              ? toString(ColorAsArray(olFlatStyle['circle-stroke-color']))
              : this.defaultValues.strokeColor,
          strokeWidth: olFlatStyle['circle-stroke-width'],
          radius: olFlatStyle['circle-radius']
        });
        break;
      case 'Polygon':
      case 'MultiPolygon':
        Object.assign(values, {
          fillColor:
            olFlatStyle['fill-color'] !== undefined
              ? toString(ColorAsArray(olFlatStyle['fill-color']))
              : this.defaultValues.fillColor,
          strokeColor:
            olFlatStyle['stroke-color'] !== undefined
              ? toString(ColorAsArray(olFlatStyle['stroke-color']))
              : this.defaultValues.strokeColor,
          strokeWidth: olFlatStyle['stroke-width']
        });
        break;
      case 'LineString':
      case 'MultiLineString':
        Object.assign(values, {
          strokeColor:
            olFlatStyle['stroke-color'] !== undefined
              ? toString(ColorAsArray(olFlatStyle['stroke-color']))
              : this.defaultValues.strokeColor,
          strokeWidth: olFlatStyle['stroke-width']
        });
        break;
      default:
        break;
    }

    return values;
  }

  private setLayerFlatStyle(data: StyleModalLayerData): void {
    const style: FlatStyle = {
      'stroke-color': data.strokeColor,
      'stroke-width': data.strokeWidth,
      'fill-color': data.fillColor,
      'circle-radius': data.radius,
      'circle-stroke-color': data.strokeColor,
      'circle-stroke-width': data.strokeWidth,
      'circle-fill-color': data.fillColor,
      'text-value': ['case', ['has', data.field], ['get', data.field], ''],
      'text-offset-x': 5,
      'text-offset-y': -5,
      'text-font': '12px Calibri,sans-serif',
      'text-fill-color': '#000',
      'text-stroke-color': '#fff',
      'text-stroke-width': 3,
      'text-overflow': true
    };

    this.layer().style = style;
  }

  private extractPropertyName(expression: unknown): string | undefined {
    if (!Array.isArray(expression)) {
      return undefined;
    }

    for (const item of expression) {
      if (Array.isArray(item) && item[0] === 'get' && item[1]) {
        return item[1];
      }

      if (Array.isArray(item)) {
        const result = this.extractPropertyName(item);
        if (result) {
          return result;
        }
      }
    }

    return undefined;
  }
}
