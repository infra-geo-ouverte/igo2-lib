import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  OnDestroy,
  OnInit,
  inject,
  input,
  model
} from '@angular/core';

import { EntityStore, EntityStoreWatcher } from '@igo2/common/entity';
import { ListComponent, ListItemDirective } from '@igo2/common/list';

import {
  BehaviorSubject,
  Observable,
  catchError,
  defaultIfEmpty,
  defer,
  finalize,
  first,
  forkJoin,
  map,
  of,
  switchMap,
  take
} from 'rxjs';

import {
  AnyLayer,
  Layer,
  LayerGroup,
  isLayerGroup,
  isLayerItem
} from '../../layer';
import { LayerService } from '../../layer/shared/layer.service';
import { IgoMap } from '../../map/shared/map';
import {
  AddedChangeEmitter,
  AddedChangeGroupEmitter,
  Catalog,
  CatalogItem,
  CatalogItemGroup,
  CatalogItemLayer,
  CatalogItemState,
  CatalogItemType
} from '../shared';
import { CatalogBrowserGroupComponent } from './catalog-browser-group.component';
import { CatalogBrowserLayerComponent } from './catalog-browser-layer.component';

// Not prefixed with ID_GROUP_PREFIX so the id is kept when a context is saved
const CATALOG_GROUP_ID_PREFIX = 'catalog-group_';

/**
 * Component to browse a catalog's groups and layers and display them on a map.
 */
@Component({
  selector: 'igo-catalog-browser',
  templateUrl: './catalog-browser.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ListComponent,
    CatalogBrowserGroupComponent,
    CatalogBrowserLayerComponent,
    ListItemDirective,
    AsyncPipe
  ]
})
export class CatalogBrowserComponent implements OnInit, OnDestroy {
  private layerService = inject(LayerService);
  private cdRef = inject(ChangeDetectorRef);

  /**
   * Catalog items store watcher
   */
  private watcher!: EntityStoreWatcher<CatalogItem>;

  // private resolution$$: Subscription;

  get resolution$(): BehaviorSubject<number | undefined> {
    return this.map().viewController.resolution$;
  }

  readonly catalogAllowLegend = model(false);

  /**
   * Catalog
   */
  readonly catalog = input.required<Catalog>();

  /**
   * Store holding the catalog's items
   */
  readonly store = input.required<EntityStore<CatalogItem, CatalogItemState>>();

  /**
   * Map to add the catalog items to
   */
  readonly map = input.required<IgoMap>();

  /**
   * Whether a group can be toggled when it's collapsed
   */
  readonly toggleCollapsedGroup = input(true);

  /**
   * Number of asynchronous add operations in progress
   */
  private pendingOperations = new BehaviorSubject(0);

  /**
   * @internal
   */
  ngOnInit() {
    const currentItems = this.map()
      .layerController.all.filter((layer) => isLayerItem(layer))
      .map((layer: Layer) => {
        return {
          id: String(layer.options.source?.id ?? layer.id),
          title: layer.title ?? '',
          type: CatalogItemType.Layer
        };
      });
    this.store().state.updateMany(currentItems, { added: true }, true);
    const catalog = this.catalog();
    if (catalog && catalog.sortDirection !== undefined) {
      this.store().view.sort({
        direction: catalog.sortDirection,
        valueAccessor: (item: CatalogItem) => item.title
      });
    }

    const catalogShowLegend = catalog ? catalog.showLegend : false;
    this.catalogAllowLegend.set(
      catalogShowLegend ? catalogShowLegend : this.catalogAllowLegend()
    );

    this.watcher = new EntityStoreWatcher(this.store(), this.cdRef);
  }

  ngOnDestroy() {
    this.watcher.destroy();
  }

  /**
   * @internal
   */
  isGroup(item: CatalogItem): boolean {
    return item.type === CatalogItemType.Group;
  }

  /**
   * @internal
   */
  isLayer(item: CatalogItem): boolean {
    return item.type === CatalogItemType.Layer;
  }

  /**
   * When a layer is added or removed, add or remove it from the map
   * @internal
   * @param event Layer added event
   */
  onLayerAddedChange(event: AddedChangeEmitter) {
    const layer = event.layer;
    this.store().state.update(layer, { added: event.added }, false);
    event.added
      ? this.addLayerToMap(layer, event)
      : this.removeLayerFromMap(layer);
  }

  /**
   * When a froup is added or removed, add or remove it from the map
   * @internal
   * @param event Group added event
   */
  onGroupAddedChange(event: AddedChangeGroupEmitter) {
    const group = event.group;
    this.store().state.updateMany(this.getGroupLayers(group), {
      added: event.added
    });
    event.added
      ? this.addGroupToMap(group, event)
      : this.removeGroupFromMap(group);
  }

  /**
   * Add layer to map
   * @param layer Catalog layer
   */
  private addLayerToMap(
    layer: CatalogItemLayer,
    event: AddedChangeEmitter | undefined
  ) {
    this.addLayersToMap([layer], event);
  }

  /**
   * Remove layer from map
   * @param layer Catalog layer
   */
  private removeLayerFromMap(layer: CatalogItemLayer) {
    this.removeLayersFromMap([layer]);
  }

  /**
   * Add multiple layers to map
   * @param catalogLayers Catalog layers
   * @param group When defined, the layers are added inside the map group of this catalog group
   */
  private addLayersToMap(
    catalogLayers: CatalogItemLayer[],
    event: AddedChangeEmitter | AddedChangeGroupEmitter | undefined,
    group?: CatalogItemGroup
  ) {
    // The map group is created once the layers are ready, so it never shows up empty
    const added$ = this.createCatalogLayers$(catalogLayers).pipe(
      switchMap((layers) => {
        const hasContent =
          layers.some((layer) => !!layer) ||
          catalogLayers.some((layer) => !!this.findLayerOnMap(layer));
        const mapGroup$: Observable<LayerGroup | undefined> =
          group && hasContent
            ? this.getOrCreateMapGroup$(group)
            : of(undefined);
        return mapGroup$.pipe(map((mapGroup) => ({ mapGroup, layers })));
      })
    );

    this.track(added$).subscribe(({ mapGroup, layers }) => {
      const validLayers = layers.filter((l): l is Layer => l !== undefined);
      if (event?.event?.type === 'click' && event?.added) {
        this.map().layersAddedByClick$.next(validLayers);
      }
      const state = this.store().state;
      state.updateMany(
        catalogLayers.filter((_layer, index) => layers[index] !== undefined),
        { added: true }
      );
      state.updateMany(
        catalogLayers.filter((_layer, index) => layers[index] === undefined),
        { added: false }
      );
      this.map().layerController.add(...validLayers);
      if (mapGroup) {
        this.fillMapGroup(mapGroup, catalogLayers);
      }
    });
  }

  /**
   * Create the layers of a catalog. A layer that fails or is unavailable
   * resolves to undefined without affecting the others.
   */
  private createCatalogLayers$(
    catalogLayers: CatalogItemLayer[]
  ): Observable<(Layer | undefined)[]> {
    if (!catalogLayers.length) {
      return of([]);
    }
    // createAsyncLayer may never complete, hence the take(1)
    return forkJoin(
      catalogLayers.map((layer) => {
        if (
          layer.options.sourceOptions &&
          !layer.options.sourceOptions.optionsFromApi
        ) {
          layer.options.sourceOptions.optionsFromApi = true;
        }
        const catalog = this.catalog();
        if (catalog?.profils?.length) {
          layer.options.security = { profils: catalog.profils };
        }
        layer.options.id = layer.id;
        return this.layerService.createAsyncLayer(layer.options).pipe(
          take(1),
          defaultIfEmpty(undefined),
          catchError(() => of(undefined))
        );
      })
    );
  }

  /**
   * Track an asynchronous operation. The pending counter is always
   * decremented, whether the operation completes, errors or is unsubscribed.
   */
  private track<T>(source$: Observable<T>): Observable<T> {
    return defer(() => {
      this.pendingOperations.next(this.pendingOperations.value + 1);
      return source$.pipe(
        finalize(() =>
          this.pendingOperations.next(this.pendingOperations.value - 1)
        )
      );
    });
  }

  /**
   * Execute a callback once every pending operation is done
   */
  private whenIdle(callback: () => void) {
    this.pendingOperations
      .pipe(first((count) => count === 0))
      .subscribe(callback);
  }

  /**
   * Remove multiple layers from map
   * @param layers Catalog layers
   */
  private removeLayersFromMap(layers: CatalogItemLayer[]) {
    this.whenIdle(() => this._removeLayersFromMap(layers));
  }

  private _removeLayersFromMap(layers: CatalogItemLayer[]) {
    layers.forEach((layer: CatalogItemLayer) => {
      this.store().state.update(layer, { added: false });
      if (layer.options.baseLayer === true) {
        const currLayer = this.map().layerController.getBySourceId(
          String(layer.options.id)
        );
        if (currLayer !== undefined) {
          this.map().layerController.remove(currLayer);
        }
      } else {
        const currLayer = this.map().layerController.getBySourceId(layer.id);
        if (currLayer !== undefined) {
          this.map().layerController.remove(currLayer);
        }
      }
    });
  }

  /**
   * Sort the layers by title. asc or desc.
   * @internal
   */
  private sortCatalogItemsByTitle(items: CatalogItem[], direction: string) {
    const returnItem = items.sort((a, b) => {
      const titleA = a.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const titleB = b.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      if (titleA < titleB) {
        return -1;
      }
      if (titleA > titleB) {
        return 1;
      }
      return 0;
    });
    switch (direction) {
      case 'asc':
        return returnItem;
      case 'desc':
        return returnItem.reverse();
      default:
        return items;
    }
  }

  /**
   * Add all the layers of a group to map
   * @param group Catalog group
   */
  private addGroupToMap(
    group: CatalogItemGroup,
    event: AddedChangeGroupEmitter
  ) {
    const layers = this.getGroupLayers(group);
    if (group.sortDirection !== undefined) {
      this.sortCatalogItemsByTitle(layers, group.sortDirection);
    }
    // The layer tree reverses the order of the layers it receives
    layers.reverse();

    // A base layer can't be part of a group, it is added on its own.
    const baseLayers = layers.filter((layer) => layer.options.baseLayer);
    if (baseLayers.length) {
      this.addLayersToMap(baseLayers, event);
    }
    const groupableLayers = layers.filter((layer) => !layer.options.baseLayer);
    if (groupableLayers.length) {
      this.addLayersToMap(groupableLayers, event, group);
    }
  }

  /**
   * Remove all the layers of a group from map. The map group is removed too,
   * unless it contains layers that don't belong to the catalog group.
   * @param group Catalog group
   */
  private removeGroupFromMap(group: CatalogItemGroup) {
    const layers = this.getGroupLayers(group);
    this.whenIdle(() => {
      this._removeLayersFromMap(layers);
      const mapGroup = this.getMapGroup(group);
      if (mapGroup && !mapGroup.children.length) {
        this.map().layerController.remove(mapGroup);
      }
    });
  }

  private getGroupLayers(group: CatalogItemGroup): CatalogItemLayer[] {
    return (group.items ?? []).filter((item) =>
      this.isLayer(item)
    ) as CatalogItemLayer[];
  }

  /**
   * The map group is identified by an id derived from the catalog group
   */
  private getMapGroupId(group: CatalogItemGroup): string {
    return `${CATALOG_GROUP_ID_PREFIX}${this.catalog().id}_${group.id}`;
  }

  private getMapGroup(group: CatalogItemGroup): LayerGroup | undefined {
    const layer = this.map().layerController.getById(this.getMapGroupId(group));
    return layer && isLayerGroup(layer) ? layer : undefined;
  }

  private getOrCreateMapGroup$(
    group: CatalogItemGroup
  ): Observable<LayerGroup> {
    const mapGroup = this.getMapGroup(group);
    if (mapGroup) {
      return of(mapGroup);
    }
    return this.layerService
      .createAsyncGroup({
        id: this.getMapGroupId(group),
        type: 'group',
        title: group.title
      })
      .pipe(
        take(1),
        map((created) => {
          this.map().layerController.add(created);
          return created;
        })
      );
  }

  /**
   * Move the catalog layers that are on the map, but outside of any group,
   * into the map group. An empty group is removed.
   */
  private fillMapGroup(
    mapGroup: LayerGroup,
    catalogLayers: CatalogItemLayer[]
  ) {
    const layerController = this.map().layerController;
    const layersToMove = catalogLayers
      .map((layer) => this.findLayerOnMap(layer))
      .filter(
        (layer): layer is AnyLayer =>
          !!layer &&
          !layer.parent &&
          layerController.layersFlattened.includes(layer)
      );
    if (layersToMove.length) {
      // moveInside keeps the given order, whereas catalogLayers is reversed
      layerController.moveInside(mapGroup, ...layersToMove.reverse());
    } else if (!mapGroup.children.length) {
      layerController.remove(mapGroup);
    }
  }

  private findLayerOnMap(layer: CatalogItemLayer): AnyLayer | undefined {
    const layerController = this.map().layerController;
    return (
      layerController.getById(layer.id) ??
      layerController.getBySourceId(layer.id)
    );
  }
}
