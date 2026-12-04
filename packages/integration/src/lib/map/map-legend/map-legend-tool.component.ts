import { AsyncPipe } from '@angular/common';
import { Component, OnDestroy, OnInit, inject, input } from '@angular/core';

import { ToolComponent } from '@igo2/common/tool';
import { IgoLanguageModule } from '@igo2/core/language';
import {
  AnyLayer,
  IgoMap,
  LayerLegendListBindingDirective,
  LayerLegendListComponent,
  LayerListControlsOptions,
  isBaseLayer
} from '@igo2/geo';

import {
  BehaviorSubject,
  Observable,
  ReplaySubject,
  Subscription,
  combineLatest
} from 'rxjs';
import { debounceTime, map } from 'rxjs/operators';

import { MapEmptyActionsComponent } from '../map-empty-actions/map-empty-actions.component';
import { createMapEmptyStateDelay } from '../map-empty-actions/map-empty-actions.utils';
import { MapState } from './../map.state';

@ToolComponent({
  name: 'mapLegend',
  title: 'igo.integration.tools.legend',
  icon: 'format_list_bulleted'
})
@Component({
  selector: 'igo-map-legend-tool',
  templateUrl: './map-legend-tool.component.html',
  styleUrls: ['./map-legend-tool.component.scss'],
  imports: [
    LayerLegendListComponent,
    LayerLegendListBindingDirective,
    MapEmptyActionsComponent,
    AsyncPipe,
    IgoLanguageModule
  ]
})
export class MapLegendToolComponent implements OnInit, OnDestroy {
  private mapState = inject(MapState);

  readonly delayedShowEmptyMapContent = createMapEmptyStateDelay(250);

  layers$ = new BehaviorSubject<AnyLayer[]>([]);
  showAllLegendsValue$ = new BehaviorSubject(false);
  change$ = new ReplaySubject<void>(1);

  private resolution$$?: Subscription;
  private visibleOrInRangeLayers$$?: Subscription;

  readonly updateLegendOnResolutionChange = input(false);

  readonly layerAdditionAllowed = input(true);

  readonly allowShowAllLegends = input(false);

  readonly showAllLegendsValue = input(false);

  readonly layerListControls = input<LayerListControlsOptions>({});

  get map(): IgoMap {
    return this.mapState.map;
  }

  get visibleOrInRangeLayers$(): Observable<AnyLayer[]> {
    return this.layers$.pipe(
      map((layers) => layers.filter((layer) => layer.displayed))
    );
  }

  get visibleLayers$(): Observable<AnyLayer[]> {
    return this.layers$.pipe(
      map((layers) => layers.filter((layer) => layer.visible))
    );
  }

  get excludeBaseLayers(): boolean {
    return this.layerListControls().excludeBaseLayers || false;
  }

  ngOnInit(): void {
    this.resolution$$ = combineLatest([
      this.map.layerController.all$,
      this.map.viewController.resolution$
    ])
      .pipe(debounceTime(10))
      .subscribe((bunch) => {
        this.layers$.next(
          bunch[0].filter(
            (layer) =>
              layer.showInLayerList !== false &&
              (!this.excludeBaseLayers || !isBaseLayer(layer))
          )
        );
      });

    if (this.allowShowAllLegends()) {
      this.mapState.showAllLegendsValue =
        this.mapState.showAllLegendsValue !== undefined
          ? this.mapState.showAllLegendsValue
          : this.showAllLegendsValue() || false;
      this.showAllLegendsValue$.next(this.mapState.showAllLegendsValue);
    } else {
      this.showAllLegendsValue$.next(false);
    }
  }

  onShowAllLegends(event: boolean) {
    this.mapState.showAllLegendsValue = event;
    this.showAllLegendsValue$.next(event);
  }

  showAllLegend() {
    if (this.layers$.getValue().length === 0) {
      return false;
    } else if (
      this.layers$.getValue().length !== 0 &&
      this.allowShowAllLegends() === false
    ) {
      let visibleOrInRangeLayers;
      this.visibleOrInRangeLayers$$ = this.visibleOrInRangeLayers$.subscribe(
        (value) => {
          visibleOrInRangeLayers = value.length === 0 ? false : true;
        }
      );

      if (visibleOrInRangeLayers === false) {
        return false;
      }
    }
    return true;
  }

  ngOnDestroy(): void {
    this.resolution$$?.unsubscribe();
    this.visibleOrInRangeLayers$$?.unsubscribe();
  }
}
