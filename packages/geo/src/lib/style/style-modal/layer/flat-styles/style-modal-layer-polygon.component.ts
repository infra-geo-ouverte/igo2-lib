import { Component, input } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { ColorPickerFormFieldComponent } from '@igo2/common/color';
import { IgoLanguageModule } from '@igo2/core/language';

@Component({
  selector: 'igo-style-modal-layer-polygon',
  imports: [
    ReactiveFormsModule,
    MatIconModule,
    MatInputModule,
    ColorPickerFormFieldComponent,
    IgoLanguageModule
  ],
  templateUrl: './style-modal-layer-polygon.component.html',
  styleUrl: './style-modal-layer-flat-styles.component.scss'
})
export class StyleModalLayerPolygonComponent {
  readonly formGroup = input.required<FormGroup>();
}
