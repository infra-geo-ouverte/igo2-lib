import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  viewChild
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

import { SanitizeHtmlPipe } from '@igo2/common/custom-html';
import { EntityStore, getEntityTitle } from '@igo2/common/entity';
import { FlexibleComponent, FlexibleState } from '@igo2/common/flexible';
import { PanelComponent } from '@igo2/common/panel';
import { ToolComponent } from '@igo2/common/tool';
import { ConfigService } from '@igo2/core/config';
import { IgoLanguageModule } from '@igo2/core/language';
import {
  FEATURE,
  Feature,
  FeatureDetailsComponent,
  FeatureDetailsDirective,
  FeatureMotion,
  FeatureStore,
  IgoMap,
  Overlay,
  OverlayService,
  Research,
  SearchResult,
  SearchResultAddButtonComponent,
  SearchResultsComponent,
  computeOlFeaturesExtent,
  featureToOl,
  featuresAreOutOfView,
  moveToOlFeatures,
  roundCoordTo,
  styleVariant
} from '@igo2/geo';

import { Coordinate } from 'ol/coordinate';
import olFormatGeoJSON from 'ol/format/GeoJSON';
import * as olProj from 'ol/proj';

import pointOnFeature from '@turf/point-on-feature';
import { BehaviorSubject, Subscription, combineLatest } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

import { DirectionState } from '../../directions/directions.state';
import { MapState } from '../../map/map.state';
import { ToolState } from '../../tool/tool.state';
import { SearchState } from '../search.state';

/**
 * Tool to browse the search results
 */
@ToolComponent({
  name: 'searchResults',
  title: 'igo.integration.tools.searchResults',
  icon: 'search'
})
@Component({
  selector: 'igo-search-results-tool',
  templateUrl: './search-results-tool.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [
    `
      :host {
        display: flex;
        flex-direction: column;
        flex: 1;
        height: 100%;
      }

      .search-results-tool-empty {
        padding: 0 16px;
      }
    `
  ],
  imports: [
    FeatureDetailsDirective,
    FlexibleComponent,
    SearchResultsComponent,
    SearchResultAddButtonComponent,
    PanelComponent,
    MatButtonModule,
    MatIconModule,
    MatTooltipModule,
    MatBadgeModule,
    FeatureDetailsComponent,
    AsyncPipe,
    IgoLanguageModule,
    SanitizeHtmlPipe
  ]
})
export class SearchResultsToolComponent implements OnInit, OnDestroy {
  private mapState = inject(MapState);
  private searchState = inject(SearchState);
  private elRef = inject(ElementRef);
  toolState = inject(ToolState);
  private directionState = inject(DirectionState);
  private overlayService = inject(OverlayService);

  /**
   * to show hide results icons
   */
  readonly showIcons = input(true);

  /**
   * Determine the top panel default state
   */
  readonly topPanelStateDefault = input('expanded');

  private searchResultsOverlayAll$$!: Subscription;

  public saveSearchResultInLayer = false;

  private searchResultsOverlayFocused!: Overlay;
  private searchResultsOverlaySelected!: Overlay;
  private searchResultsOverlayAll!: Overlay;

  private getRoute$$?: Subscription;
  public isSelectedResultOutOfView$ = new BehaviorSubject(false);
  private isSelectedResultOutOfView$$!: Subscription;
  private destroyRef = inject(DestroyRef);
  public debouncedEmpty = signal(true);

  private searchResult = viewChild(SearchResultsComponent);

  /**
   * Store holding the search results
   * @internal
   */
  get store(): EntityStore<SearchResult> {
    return this.searchState.store;
  }

  /**
   * Map to display the results on
   * @internal
   */
  get map(): IgoMap {
    return this.mapState.map;
  }

  get featureTitle(): string | undefined {
    return this.feature() ? getEntityTitle(this.feature()!) : undefined;
  }

  feature = signal<Feature | undefined>(undefined);

  public term = '';
  private searchTerm$$!: Subscription;

  readonly topPanelState = input<FlexibleState>();

  public topPanelStateValue = linkedSignal<
    FlexibleState | undefined,
    FlexibleState
  >({
    source: this.topPanelState,
    computation: (v, previous) => v ?? previous?.value ?? 'initial'
  });

  get termSplitter(): string {
    return this.searchState.searchTermSplitter$.value;
  }

  private format = new olFormatGeoJSON();

  get stores(): FeatureStore<Feature>[] {
    return this.searchState.searchLayerStores;
  }

  constructor() {
    const configService = inject(ConfigService);

    this.saveSearchResultInLayer = configService.getConfig(
      'saveSearchResultInLayer'
    );

    effect(() => {
      this.topPanelStateValue(); // re-run on state change
      const igoList = this.computeElementRef()[0];
      const selected = this.computeElementRef()[1];
      if (selected) {
        setTimeout(() => {
          // To be sure the flexible component has been displayed yet
          if (!this.isScrolledIntoView(igoList, selected)) {
            this.adjustTopPanel(igoList, selected);
          }
        }, FlexibleComponent.transitionTime + 50);
      }
    });
  }

  ngOnInit() {
    this.searchResultsOverlayFocused = this.overlayService.create(
      this.mapState.map,
      this.searchState.searchOverlayStyle?.focus ??
        styleVariant(this.mapState.map.viewController, 'focus')
    );

    this.searchResultsOverlaySelected = this.overlayService.create(
      this.mapState.map,
      this.searchState.searchOverlayStyle?.selection ??
        styleVariant(this.mapState.map.viewController, 'selection')
    );

    this.searchResultsOverlayAll = this.overlayService.create(
      this.mapState.map,
      this.searchState.searchOverlayStyle?.base ??
        styleVariant(this.mapState.map.viewController)
    );

    this.handleShowAllResults();

    this.searchTerm$$ = this.searchState.searchTerm$.subscribe((searchTerm) => {
      if (
        searchTerm !== undefined &&
        searchTerm !== null &&
        searchTerm !== ''
      ) {
        this.term = searchTerm;
        this.debouncedEmpty.set(false);
      } else if (searchTerm === '') {
        this.clearResultOverlays();
        this.searchState.clearSelectedResult();
        this.debouncedEmpty.set(true);
      }
    });

    for (const res of this.store.stateView.all$().value) {
      if (this.store.state.get(res.entity).selected === true) {
        this.topPanelStateValue.set('expanded');
      }
    }

    this.searchState.searchSettingsChange$.subscribe(() => {
      this.searchResult()?.resetPage();
    });

    this.monitorResultOutOfView();

    this.store.stateView.empty$
      .pipe(debounceTime(1500), takeUntilDestroyed(this.destroyRef))
      .subscribe((empty) => this.debouncedEmpty.set(empty));

    this.store.stateView
      .firstBy$((e) => e.state.focused)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((element) => {
        const feature = element ? (element.entity.data as Feature) : undefined;
        this.feature.set(feature);
      });
  }

  private handleShowAllResults() {
    this.searchResultsOverlayAll$$ = combineLatest([
      this.store.entities$,
      this.searchState.searchResultsGeometryEnabled$
    ]).subscribe((bunch) => {
      const searchResults = bunch[0];
      const enabled = bunch[1];
      const features = searchResults
        .filter((sr) => sr.meta.dataType === FEATURE)
        .map((sr) => sr.data as Feature);
      if (enabled && features.length) {
        this.searchResultsOverlayAll.setFeatures(features, FeatureMotion.None);
      } else {
        this.searchResultsOverlayFocused?.clear();
        this.searchResultsOverlayAll?.clear();
      }
    });
  }

  private monitorResultOutOfView() {
    this.isSelectedResultOutOfView$$ = combineLatest([
      this.map.viewController.state$,
      this.searchState.selectedResult$
    ])
      .pipe(debounceTime(100), takeUntilDestroyed(this.destroyRef))
      .subscribe((bunch) => {
        const selectedResult = bunch[1] as SearchResult<Feature>;
        if (!selectedResult) {
          this.isSelectedResultOutOfView$.next(false);
          return;
        }
        if (selectedResult.data.geometry) {
          const selectedOlFeature = featureToOl(
            selectedResult.data,
            this.map.projectionCode
          );
          const selectedOlFeatureExtent = computeOlFeaturesExtent(
            [selectedOlFeature],
            this.map.viewController.getOlProjection()
          );
          this.isSelectedResultOutOfView$.next(
            featuresAreOutOfView(
              this.map.viewController.getExtent(),
              selectedOlFeatureExtent
            )
          );
        }
      });
  }

  ngOnDestroy() {
    this.searchTerm$$.unsubscribe();
    if (this.isSelectedResultOutOfView$$) {
      this.isSelectedResultOutOfView$$.unsubscribe();
    }
    if (this.searchResultsOverlayAll$$) {
      this.searchResultsOverlayAll$$.unsubscribe();
    }
    if (this.getRoute$$) {
      this.getRoute$$.unsubscribe();
    }
  }

  /**
   * Try to add a feature to the map when it's being focused
   * @internal
   * @param result A search result that could be a feature
   */
  onResultFocus(result: SearchResult) {
    if (this.store.state.get(result).selected) {
      this.searchResultsOverlayFocused.clear();
    } else {
      this.addResultToOverlay(
        result,
        this.searchResultsOverlayFocused,
        this.searchState.featureMotion.focus
      );
    }
  }

  onResultUnfocus(result: SearchResult) {
    if (!this.store.state.get(result).selected) {
      this.searchResultsOverlayFocused.clear();
    }
  }

  /**
   * Try to add a feature to the map when it's being selected
   * @internal
   * @param result A search result that could be a feature or some layer options
   */
  onResultSelect(result: SearchResult) {
    this.clearResultOverlays();
    this.addResultToOverlay(
      result,
      this.searchResultsOverlaySelected,
      this.searchState.featureMotion.selected
    );
    this.searchState.setSelectedResult(result);

    if (this.topPanelStateValue() === 'initial') {
      if (this.topPanelStateDefault() !== 'collapsed') {
        this.topPanelStateValue.set('expanded');
      } else {
        this.topPanelStateValue.set('collapsed');
      }
    }

    if (this.topPanelStateValue() === 'expanded') {
      const igoList = this.computeElementRef()[0];
      const selected = this.computeElementRef()[1];
      if (!this.isScrolledIntoView(igoList, selected)) {
        this.adjustTopPanel(igoList, selected);
      }
    }
  }

  onSearch(event: { research: Research; results: SearchResult[] }) {
    const results = event.results;
    const newResults = this.store.entities$.value
      .filter((result: SearchResult) => result.source !== event.research.source)
      .concat(results);

    this.store.load(newResults);

    for (const res of this.store.all()) {
      if (
        this.store.state.get(res).focused === true &&
        this.store.state.get(res).selected !== true
      ) {
        this.store.state.update(res, { focused: false }, true);
      }
    }

    setTimeout(() => {
      const igoList = this.elRef.nativeElement.querySelector('igo-list');
      let moreResults;
      event.research.request.subscribe((source) => {
        if (!source[0] || !source[0].source) {
          moreResults = null;
        } else if (source[0].source.getId() === 'icherche') {
          moreResults = igoList.querySelector('.icherche .moreResults');
        } else if (source[0].source.getId() === 'ilayer') {
          moreResults = igoList.querySelector('.ilayer .moreResults');
        } else if (source[0].source.getId() === 'nominatim') {
          moreResults = igoList.querySelector('.nominatim .moreResults');
        } else {
          moreResults = igoList.querySelector(
            '.' + source[0].source.getId() + ' .moreResults'
          );
        }

        if (
          moreResults !== null &&
          !this.isScrolledIntoView(igoList, moreResults)
        ) {
          igoList.scrollTop =
            moreResults.offsetTop +
            moreResults.offsetHeight -
            igoList.clientHeight;
        }
      });
    }, 250);
  }

  private clearResultOverlays() {
    this.searchResultsOverlayFocused?.clear();
    this.searchResultsOverlaySelected?.clear();
  }

  computeElementRef() {
    const items = document.getElementsByTagName('igo-search-results-item');
    const igoList =
      this.elRef.nativeElement.getElementsByTagName('igo-list')[0];
    let selectedItem;

    for (let i = 0; i < items.length; i++) {
      if (items[i].className.includes('igo-list-item-selected')) {
        selectedItem = items[i];
      }
    }
    return [igoList, selectedItem];
  }

  adjustTopPanel(elemSource: HTMLElement, elem: HTMLElement) {
    if (!this.isScrolledIntoView(elemSource, elem)) {
      const firstChild = elem.children[0];
      const childHeight =
        firstChild instanceof HTMLElement ? firstChild.offsetHeight : 0;
      elemSource.scrollTop =
        elem.offsetTop + childHeight - elemSource.clientHeight;
    }
  }

  toggleTopPanel(event?: MouseEvent) {
    if (event && (event.target as any)?.className !== 'igo-panel-title') {
      return;
    } else {
      if (this.topPanelStateValue() === 'expanded') {
        this.topPanelStateValue.set('collapsed');
      } else {
        this.topPanelStateValue.set('expanded');
      }
    }
  }

  zoomToFeatureExtent() {
    const feature = this.feature();
    if (feature?.geometry) {
      const localOlFeature = this.format.readFeature(feature, {
        dataProjection: feature.projection,
        featureProjection: this.map.projectionCode
      });
      moveToOlFeatures(
        this.map.viewController,
        localOlFeature,
        FeatureMotion.Zoom
      );
    }
  }

  /**
   * Try to add a feature to the map overlay
   * @param result A search result that could be a feature
   * @param motion A FeatureMotion to trigger when adding the searchresult to the map search overlay
   */
  private addResultToOverlay(
    result: SearchResult,
    overlay: Overlay,
    motion: FeatureMotion = FeatureMotion.Default
  ) {
    if (result.meta.dataType !== FEATURE) {
      return undefined;
    }
    const feature = (result as SearchResult<Feature>).data;

    // Sometimes features have no geometry. It happens with some GetFeatureInfo
    if (!feature.geometry) {
      return;
    }

    if (!feature.meta) {
      return;
    }

    overlay.setFeatures([feature], motion);
  }

  isScrolledIntoView(elemSource: HTMLElement, elem: HTMLElement) {
    const padding = 6;
    const docViewTop = elemSource.scrollTop;
    const docViewBottom = docViewTop + elemSource.clientHeight;

    const elemTop = elem.offsetTop;
    const elemBottom = elemTop + elem.clientHeight + padding;
    return elemBottom <= docViewBottom && elemTop >= docViewTop;
  }

  getRoute() {
    this.toolState.toolbox.activateTool('directions');
    this.toolState.openSidenav$.next(true);
    this.directionState.stopsStore.clearStops();
    setTimeout(() => {
      let routingCoordLoaded = false;
      if (this.getRoute$$) {
        this.getRoute$$.unsubscribe();
      }
      this.getRoute$$ =
        this.directionState.stopsStore.storeInitialized$.subscribe(() => {
          if (
            this.directionState.stopsStore.storeInitialized$.value &&
            !routingCoordLoaded
          ) {
            routingCoordLoaded = true;
            const stop = this.directionState.stopsStore
              .all()
              .find((e) => e.position === 1);
            let coord;
            const feature = this.feature();
            if (feature?.geometry) {
              if (feature.geometry.type === 'Point') {
                coord = [
                  feature.geometry.coordinates[0],
                  feature.geometry.coordinates[1]
                ];
              } else {
                const point = pointOnFeature(feature.geometry);
                coord = [
                  point.geometry.coordinates[0],
                  point.geometry.coordinates[1]
                ];
              }
            }
            if (stop) {
              stop.text = this.featureTitle ?? '';
              stop.coordinates = coord;
              this.directionState.stopsStore.update(stop);
            }
            if (this.map.geolocationController.position$.value) {
              const currentPos = this.map.geolocationController.position$.value;
              const stop = this.directionState.stopsStore
                .all()
                .find((e) => e.position === 0);
              const currentCoord = olProj.transform(
                currentPos.position,
                currentPos.projection,
                'EPSG:4326'
              );
              const coord: Coordinate = roundCoordTo(
                [currentCoord[0], currentCoord[1]],
                6
              );
              if (stop) {
                stop.text = coord.join(',');
                stop.coordinates = coord;
                this.directionState.stopsStore.update(stop);
              }
            }
          }
        });
    }, 250);
  }
}
