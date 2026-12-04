import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject,
  input
} from '@angular/core';

import { ToolComponent } from '@igo2/common/tool';
import { ConfigService } from '@igo2/core/config';
import { Media, MediaService } from '@igo2/core/media';
import {
  AnyLayer,
  ExportButtonComponent,
  ExportOptions,
  IgoMap,
  Layer,
  LayerListControlsEnum,
  LayerListControlsOptions,
  LayerViewerComponent,
  LayerViewerOptions,
  MetadataButtonComponent,
  OgcFilterButtonComponent,
  TimeFilterButtonComponent,
  TrackFeatureButtonComponent
} from '@igo2/geo';

import { Observable } from 'rxjs';

import {
  ImportExportMode,
  ImportExportState
} from '../../import-export/import-export.state';
import { WorkspaceButtonComponent } from '../../workspace';
import { MapEmptyActionsComponent } from '../map-empty-actions/map-empty-actions.component';
import { createMapEmptyStateDelay } from '../map-empty-actions/map-empty-actions.utils';
import { ToolState } from './../../tool/tool.state';
import { MapState } from './../map.state';

@ToolComponent({
  name: 'mapDetails',
  title: 'igo.integration.tools.map',
  icon: 'map'
})
@Component({
  selector: 'igo-map-details-tool',
  templateUrl: './map-details-tool.component.html',
  styleUrls: ['./map-details-tool.component.scss'],
  imports: [
    LayerViewerComponent,
    WorkspaceButtonComponent,
    ExportButtonComponent,
    OgcFilterButtonComponent,
    TimeFilterButtonComponent,
    TrackFeatureButtonComponent,
    MetadataButtonComponent,
    MapEmptyActionsComponent,
    AsyncPipe
  ]
})
export class MapDetailsToolComponent implements OnInit {
  private mapState = inject(MapState);
  private toolState = inject(ToolState);
  private importExportState = inject(ImportExportState);
  private configService = inject(ConfigService);
  mediaService = inject(MediaService);
  private cdr = inject(ChangeDetectorRef);

  isDesktop = false;
  readonly delayedShowEmptyMapContent = createMapEmptyStateDelay(250);

  readonly toggleLegendOnVisibilityChange = input(false);

  readonly expandLegendOfVisibleLayers = input(false);

  readonly updateLegendOnResolutionChange = input(false);

  readonly ogcButton = input(true);

  readonly timeButton = input(true);

  readonly layerListControls = input<LayerListControlsOptions>({});

  readonly queryBadge = input(false);

  readonly layerAdditionAllowed = input(true);

  private _layerViewerOptions: Partial<LayerViewerOptions>;
  get layerViewerOptions(): LayerViewerOptions {
    return {
      filterAndSortOptions: this.layerFilterAndSortOptions,
      legend: {
        showForVisibleLayers: this.expandLegendOfVisibleLayers(),
        showOnVisibilityChange: this.toggleLegendOnVisibilityChange(),
        updateOnResolutionChange: this.updateLegendOnResolutionChange()
      },
      queryBadge: this.queryBadge(),
      ...this._layerViewerOptions
    };
  }

  get map(): IgoMap {
    return this.mapState.map;
  }

  get layers$(): Observable<AnyLayer[]> {
    return this.map.layerController.all$;
  }

  get excludeBaseLayers(): boolean {
    return this.layerListControls().excludeBaseLayers || false;
  }

  get layerFilterAndSortOptions(): any {
    const filterSortOptions = Object.assign(
      {
        showToolbar: LayerListControlsEnum.default
      },
      this.layerListControls()
    );

    switch (this.layerListControls().showToolbar) {
      case LayerListControlsEnum.always:
        filterSortOptions.showToolbar = LayerListControlsEnum.always;
        break;
      case LayerListControlsEnum.never:
        filterSortOptions.showToolbar = LayerListControlsEnum.never;
        break;
      default:
        break;
    }
    return filterSortOptions;
  }

  constructor() {
    this._layerViewerOptions = this.configService.getConfig('layer');
  }

  ngOnInit(): void {
    this.handleMedia();
  }

  activateExport(layer: Layer) {
    let id = layer.id;
    if (layer.options.workspace?.workspaceId) {
      id =
        layer.options.workspace.workspaceId !== layer.id
          ? layer.options.workspace.workspaceId
          : layer.id;
    }
    this.importExportState.setsExportOptions({ layers: [id] } as ExportOptions);
    this.importExportState.setMode(ImportExportMode.export);
    this.toolState.toolbox.activateTool('importExport');
  }

  private handleMedia(): void {
    this.mediaService.media$.subscribe((result) => {
      this.isDesktop = result === Media.Desktop;
      this.cdr.detectChanges();
    });
  }
}
