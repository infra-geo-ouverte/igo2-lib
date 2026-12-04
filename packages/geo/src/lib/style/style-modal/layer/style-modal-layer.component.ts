import { Component, OnInit, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle
} from '@angular/material/dialog';

import { IgoLanguageModule } from '@igo2/core/language';

import type Feature from 'ol/Feature';
import type Geometry from 'ol/geom/Geometry';

import { VectorLayer } from '../../../layer/shared/layers/vector-layer';
import { VectorTileLayer } from '../../../layer/shared/layers/vectortile-layer';
import { isOlFlatStyleLike } from '../../shared/style-ol.utils';
import type { AnyStyle } from '../../shared/style.interface';
import type { LayerMatDialogData } from '../shared/style-modal.interface';
import { StyleModalLayerFlatStylesComponent } from './flat-styles/style-modal-layer-flat-styles.component';

@Component({
  selector: 'igo-style-modal-layer',
  templateUrl: './style-modal-layer.component.html',
  styleUrls: ['./style-modal-layer.component.scss'],
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatButtonModule,
    IgoLanguageModule,
    StyleModalLayerFlatStylesComponent
  ]
})
export class StyleModalLayerComponent implements OnInit {
  readonly dialogRef =
    inject<MatDialogRef<StyleModalLayerComponent>>(MatDialogRef);
  readonly data = inject<LayerMatDialogData>(MAT_DIALOG_DATA);

  public features: Feature<Geometry>[] = [];
  private initialLayerStyle!: AnyStyle;

  isOlFlatStyleLike(): boolean {
    return isOlFlatStyleLike(this.data.layer.style);
  }

  ngOnInit(): void {
    this.features = this.getLayerFeatures();
    this.initialLayerStyle = JSON.parse(JSON.stringify(this.data.layer.style));
  }

  private getLayerFeatures(): Feature<Geometry>[] {
    if (this.data.layer instanceof VectorLayer) {
      return this.data.layer.ol.getSource()?.getFeatures() ?? [];
    }
    if (this.data.layer instanceof VectorTileLayer) {
      const extent = this.data.layer.map?.viewController.getExtent();
      return extent ? this.data.layer.ol.getFeaturesInExtent(extent) : [];
    }
    return [];
  }

  cancel(): void {
    this.dialogRef.close();
    this.data.layer.style = this.initialLayerStyle;
  }

  confirm(): void {
    this.dialogRef.close();
  }

  openPicker(): void {
    this.dialogRef.disableClose = true;
  }

  closePicker(): void {
    this.dialogRef.disableClose = false;
  }
}
