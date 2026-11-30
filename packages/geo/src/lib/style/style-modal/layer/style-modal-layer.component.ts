import { Component, OnInit, inject, model, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle
} from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { IgoLanguageModule } from '@igo2/core/language';

import { GeostylerLayerStyle } from '../../geostyler/geostyler.interface';
import {
  isOlFlatStyleLike,
  isSpecificEngineLayerStyle
} from '../../shared/style-ol.utils';
import { AnyStyle } from '../../shared/style.interface';
import { StyleService } from '../../style.service';
import { LayerMatDialogData } from '../shared/style-modal.interface';
import { StyleModalLayerFlatComponent } from './style-modal-layer-flat.component';
import { StyleModalLayerGeostylerComponent } from './style-modal-layer-geostyler.component';

@Component({
  selector: 'igo-style-modal-layer',
  templateUrl: './style-modal-layer.component.html',
  styleUrls: ['./style-modal-layer.component.scss'],
  imports: [
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatButtonModule,
    MatProgressSpinnerModule,
    IgoLanguageModule,
    StyleModalLayerFlatComponent,
    StyleModalLayerGeostylerComponent
  ]
})
export class StyleModalLayerComponent implements OnInit {
  dialogRef = inject<MatDialogRef<StyleModalLayerComponent>>(MatDialogRef);
  private styleService = inject(StyleService);
  data = inject<LayerMatDialogData>(MAT_DIALOG_DATA);
  confirmFlag = model(false);
  convertedEngineStyle = model<GeostylerLayerStyle>();
  editorMode = signal<'loading' | 'flat' | 'geostyler' | 'unsupported'>(
    'loading'
  );

  private initialLayerStyle!: AnyStyle;

  async convertedStyle(): Promise<AnyStyle | string | undefined> {
    return isSpecificEngineLayerStyle(this.style, 'Geostyler')
      ? this.style
      : this.styleService.convertTo(this.style, 'Geostyler');
  }

  get style(): AnyStyle | undefined {
    return this.data.layer.style;
  }

  ngOnInit(): void {
    this.initialLayerStyle = JSON.parse(JSON.stringify(this.style));
    void this.loadEditor();
  }

  private async loadEditor(): Promise<void> {
    try {
      const convertedStyle = await this.convertedStyle();
      if (isSpecificEngineLayerStyle(convertedStyle, 'Geostyler')) {
        this.convertedEngineStyle.set({
          type: 'Geostyler',
          style: convertedStyle.style as GeostylerLayerStyle['style']
        });
        this.editorMode.set('geostyler');
        return;
      }

      this.editorMode.set(
        isOlFlatStyleLike(this.style) ? 'flat' : 'unsupported'
      );
    } catch (error) {
      console.error('Could not convert the layer style to Geostyler.', error);
      this.editorMode.set(
        isOlFlatStyleLike(this.style) ? 'flat' : 'unsupported'
      );
    }
  }

  cancel() {
    this.dialogRef.close();
    this.data.layer.style = this.initialLayerStyle;
  }
  confirm() {
    this.confirmFlag.set(true);
    this.dialogRef.close();
  }
  openPicker() {
    this.dialogRef.disableClose = true;
  }
  closePicker() {
    this.dialogRef.disableClose = false;
  }
}
