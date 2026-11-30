import { Dialog } from '@angular/cdk/dialog';
import {
  OVERLAY_DEFAULT_CONFIG,
  Overlay,
  OverlayContainer
} from '@angular/cdk/overlay';
import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { IgoLanguageModule } from '@igo2/core/language';

import { VectorLayer } from '../../../layer/shared/layers/vector-layer';
import { StyleModalLayerComponent } from '../layer/style-modal-layer.component';
import { LayerMatDialogData } from '../shared/style-modal.interface';

@Component({
  selector: 'igo-style-modal-layer-button',
  templateUrl: './style-modal-layer-button.component.html',
  styleUrls: ['./style-modal-layer-button.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Keep this dialog out of CDK's native top layer so Ant overlays can appear above it.
  providers: [
    MatDialog,
    Dialog,
    Overlay,
    { provide: OVERLAY_DEFAULT_CONFIG, useValue: { usePopover: false } }
  ],
  imports: [MatButtonModule, MatTooltipModule, MatIconModule, IgoLanguageModule]
})
export class StyleModalLayerButtonComponent {
  private dialog = inject(MatDialog);
  private overlayContainer = inject(OverlayContainer);

  readonly layer = input<VectorLayer>();

  /**
   * Open the style modal dialog box
   */
  openStyleModalDialog() {
    setTimeout(() => {
      // open the dialog box used to style features
      const data: LayerMatDialogData = { layer: this.layer()! };
      const overlayElement = this.overlayContainer.getContainerElement();
      const previousZIndex = overlayElement.style.zIndex;
      // GeoStyler's nested Ant modal uses z-index 1000.
      // Lower the CDK overlay first so its nested modal is rendered above the dialog.
      overlayElement.style.zIndex = '999';
      const dialogRef = this.dialog.open(StyleModalLayerComponent, {
        disableClose: false,
        data,
        width: '85vw',
        maxWidth: '85vw',
        maxHeight: '85vh',
        autoFocus: false
      });
      dialogRef.afterClosed().subscribe(() => {
        overlayElement.style.zIndex = previousZIndex;
      });
    }, 250);
  }
}
