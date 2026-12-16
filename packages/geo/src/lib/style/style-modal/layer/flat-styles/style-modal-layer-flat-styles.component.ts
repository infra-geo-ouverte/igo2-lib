import { KeyValuePipe } from '@angular/common';
import { Component, OnInit, inject, input, model } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';

import { IgoLanguageModule } from '@igo2/core/language';

import Feature from 'ol/Feature';
import Geometry, { type Type } from 'ol/geom/Geometry';

import { isOlFlatStyleLike } from '../../../shared/style-ol.utils';
import type { AnyStyle } from '../../../shared/style.interface';
import type { StyleModalLayerData } from '../../shared/style-modal.interface';
import { StyleModalLayerLineComponent } from './style-modal-layer-line.component';
import { StyleModalLayerPointComponent } from './style-modal-layer-point.component';
import { StyleModalLayerPolygonComponent } from './style-modal-layer-polygon.component';
import {
  DEFAULT_STYLE_MODAL_LAYER_DATA,
  getStyleModalLayerData,
  updateStyleModalLayer
} from './style-modal-layer-style.utils';

type StyleEditorGeometry = 'point' | 'line' | 'polygon';

@Component({
  selector: 'igo-style-modal-layer-flat-styles',
  imports: [
    ReactiveFormsModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    KeyValuePipe,
    IgoLanguageModule,
    StyleModalLayerPointComponent,
    StyleModalLayerLineComponent,
    StyleModalLayerPolygonComponent
  ],
  templateUrl: './style-modal-layer-flat-styles.component.html',
  styleUrl: './style-modal-layer-flat-styles.component.scss'
})
export class StyleModalLayerFlatStylesComponent implements OnInit {
  readonly style = model<AnyStyle | undefined>(undefined);
  readonly features = input<Feature<Geometry>[]>([]);

  private readonly formBuilder = inject(FormBuilder);
  public form!: FormGroup;
  public featuresProperties = new Map<string, number>();
  public mostFrequentGeometryType?: Type;

  get editorGeometry(): StyleEditorGeometry {
    switch (this.mostFrequentGeometryType) {
      case 'Point':
      case 'MultiPoint':
        return 'point';
      case 'LineString':
      case 'MultiLineString':
        return 'line';
      default:
        return 'polygon';
    }
  }

  isOlFlatStyleLike(): boolean {
    return isOlFlatStyleLike(this.style());
  }

  ngOnInit(): void {
    this.computeLayerInfo(this.features());
    if (this.isOlFlatStyleLike()) {
      this.buildForm();
    }
  }

  private computeLayerInfo(features: Feature<Geometry>[]): void {
    const geometryTypes = new Map<Type, number>();

    for (const feature of features) {
      const type = feature.getGeometry()?.getType();
      if (type) {
        geometryTypes.set(type, (geometryTypes.get(type) ?? 0) + 1);
      }

      for (const property of Object.keys(feature.getProperties())) {
        if (property === 'geometry' || property.startsWith('_')) {
          continue;
        }
        this.featuresProperties.set(
          property,
          (this.featuresProperties.get(property) ?? 0) + 1
        );
      }
    }

    for (const [type, count] of geometryTypes) {
      if (
        !this.mostFrequentGeometryType ||
        count > (geometryTypes.get(this.mostFrequentGeometryType) ?? 0)
      ) {
        this.mostFrequentGeometryType = type;
      }
    }
  }

  private buildForm(): void {
    const style = this.style();
    if (!isOlFlatStyleLike(style)) {
      return;
    }

    const initialValues = {
      ...DEFAULT_STYLE_MODAL_LAYER_DATA,
      ...getStyleModalLayerData(style, this.mostFrequentGeometryType)
    };

    this.form = this.formBuilder.group({
      fillColor: [initialValues.fillColor],
      strokeColor: [initialValues.strokeColor],
      strokeWidth: [initialValues.strokeWidth],
      field: [initialValues.field],
      radius: [initialValues.radius]
    });
    this.form.valueChanges.subscribe(() => this.applyFormValues());
  }

  private applyFormValues(): void {
    const style = this.style();
    if (!isOlFlatStyleLike(style)) {
      return;
    }

    const values = this.form.getRawValue();
    const data: StyleModalLayerData = {
      ...values,
      field: values.field ?? undefined
    };
    this.style.set(
      updateStyleModalLayer(style, data, this.mostFrequentGeometryType)
    );
  }
}
