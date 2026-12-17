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
  take
} from 'rxjs';

import { AnyLayer, Layer, LayerGroup, isLayerItem } from '../../layer';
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
    this.refreshGroupsState();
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
   * @param layers Catalog layers
   */
  private addLayersToMap(
    catalogLayers: CatalogItemLayer[],
    event: AddedChangeEmitter | AddedChangeGroupEmitter | undefined
  ) {
    this.track(this.createCatalogLayers$(catalogLayers)).subscribe((layers) => {
      const validLayers = layers.filter((l): l is Layer => l !== undefined);
      if (event?.event?.type === 'click' && event?.added) {
        this.map().layersAddedByClick$.next(validLayers);
      }
      this.store().state.updateMany(
        catalogLayers.filter((_layer, index) => layers[index] !== undefined),
        { added: true }
      );
      this.store().state.updateMany(
        catalogLayers.filter((_layer, index) => layers[index] === undefined),
        { added: false }
      );
      this.map().layerController.add(...validLayers);
      this.refreshGroupsState();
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
      catalogLayers.map((layer) =>
        this.layerService
          .createAsyncLayer(this.prepareCatalogLayerOptions(layer))
          .pipe(
            take(1),
            defaultIfEmpty(undefined),
            catchError(() => of(undefined))
          )
      )
    );
  }

  private prepareCatalogLayerOptions(layer: CatalogItemLayer) {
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
    return layer.options;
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
    this.whenIdle(() => {
      this._removeLayersFromMap(layers);
      this.refreshGroupsState();
    });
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
    let layers: CatalogItem[] = (group.items ?? []).filter((item) =>
      this.isLayer(item)
    );
    if (group.sortDirection !== undefined) {
      layers = this.sortCatalogItemsByTitle(layers, group.sortDirection);
    }
    // The layer tree reverses the order of the layers it receives
    const catalogLayers = layers.reverse() as CatalogItemLayer[];
    const state = this.store().state;
    const layerController = this.map().layerController;

    // A base layer can't be part of a group, it is added on its own.
    const baseLayers = catalogLayers.filter(
      (layer) => layer.options.baseLayer === true
    );
    const groupableLayers = catalogLayers.filter(
      (layer) => layer.options.baseLayer !== true
    );
    if (baseLayers.length) {
      this.addLayersToMap(baseLayers, event);
    }
    if (!groupableLayers.length) {
      return;
    }

    const existingLayers = new Map<CatalogItemLayer, AnyLayer>();
    const missingLayers: CatalogItemLayer[] = [];
    groupableLayers.forEach((layer) => {
      const found = this.findLayerOnMap(layer);
      found ? existingLayers.set(layer, found) : missingLayers.push(layer);
    });
    const mapLayerGroup = this.getGroupOnMap(group);

    state.update(group, { pending: true });
    const content$ = this.createGroupContent$(
      group,
      mapLayerGroup,
      missingLayers
    ).pipe(finalize(() => state.update(group, { pending: false })));

    this.track(content$).subscribe((content) => {
      if (content) {
        const { target, created } = content;
        const createdIds = new Set(created.map((layer) => String(layer.id)));
        const isOnMap = (layer: AnyLayer) =>
          layerController.all.includes(layer);
        const addedCatalogLayers = groupableLayers.filter(
          (layer) =>
            createdIds.has(String(layer.id)) ||
            (existingLayers.has(layer) && isOnMap(existingLayers.get(layer)!))
        );
        // Only the layers outside of any group are brought into the group
        const layersToMove = [...existingLayers.values()].filter(
          (layer) =>
            layerController.layersFlattened.includes(layer) && !layer.parent
        );

        if (!mapLayerGroup) {
          if (created.length || layersToMove.length) {
            layerController.add(target);
            state.update(group, { mapLayerGroup: target });
          }
          if (layersToMove.length) {
            layerController.moveInside(target, ...layersToMove);
          }
        } else if (this.isLayerGroupOnMap(target)) {
          layerController.add(...created);
          if (created.length || layersToMove.length) {
            layerController.moveInside(target, ...created, ...layersToMove);
          }
        } else {
          // The group was removed from the map while the layers were loading
          layerController.add(...created);
        }

        const createdLayers = created.filter(isLayerItem);
        if (event.event.type === 'click' && createdLayers.length) {
          this.map().layersAddedByClick$.next(createdLayers);
        }
        state.updateMany(addedCatalogLayers, { added: true });
        state.updateMany(
          groupableLayers.filter(
            (layer) => !addedCatalogLayers.includes(layer)
          ),
          { added: false }
        );
      }
      this.refreshGroupsState();
    });
  }

  /**
   * Create the layers missing from the map, either inside a new LayerGroup or
   * for the LayerGroup already on the map
   */
  private createGroupContent$(
    group: CatalogItemGroup,
    mapLayerGroup: LayerGroup | undefined,
    missingLayers: CatalogItemLayer[]
  ): Observable<{ target: LayerGroup; created: AnyLayer[] } | undefined> {
    const children = missingLayers.map((layer) =>
      this.prepareCatalogLayerOptions(layer)
    );
    // Both services may never complete, hence the take(1)
    const content$: Observable<{ target: LayerGroup; created: AnyLayer[] }> =
      mapLayerGroup
        ? (children.length
            ? this.layerService.createLayers(children)
            : of([] as (AnyLayer | undefined)[])
          ).pipe(
            map((layers) => ({
              target: mapLayerGroup,
              created: layers.filter((layer): layer is AnyLayer => !!layer)
            }))
          )
        : this.layerService
            .createAsyncGroup({ type: 'group', title: group.title, children })
            .pipe(map((target) => ({ target, created: [...target.children] })));

    return content$.pipe(
      take(1),
      catchError(() => of(undefined))
    );
  }

  /**
   * Remove all the layers of a group from map
   * @param group Catalog group
   */
  private removeGroupFromMap(group: CatalogItemGroup) {
    const layers = (group.items ?? []).filter((item) =>
      this.isLayer(item)
    ) as CatalogItemLayer[];
    const state = this.store().state;
    state.update(group, { pending: true });

    this.whenIdle(() => {
      const mapLayerGroup = this.getGroupOnMap(group);
      if (mapLayerGroup) {
        this.releaseForeignLayers(mapLayerGroup, layers);
        this.map().layerController.remove(mapLayerGroup);
      }
      this._removeLayersFromMap(layers);
      state.update(group, { mapLayerGroup: undefined, pending: false });
      this.refreshGroupsState();
    });
  }

  /**
   * Move out of the map group the layers that don't belong to the catalog
   * group so they are not removed with it
   */
  private releaseForeignLayers(
    mapLayerGroup: LayerGroup,
    catalogLayers: CatalogItemLayer[]
  ) {
    const ids = new Set(catalogLayers.map((layer) => layer.id));
    const foreignLayers = mapLayerGroup.children.filter(
      (child) =>
        !ids.has(String(child.id)) && !ids.has(String(child.dataSource?.id))
    );
    if (foreignLayers.length) {
      this.map().layerController.moveAbove(mapLayerGroup, ...foreignLayers);
    }
  }

  private findLayerOnMap(layer: CatalogItemLayer): AnyLayer | undefined {
    const layerController = this.map().layerController;
    return (
      layerController.getById(layer.id) ??
      layerController.getBySourceId(layer.id)
    );
  }

  private isLayerGroupOnMap(group: LayerGroup | undefined): boolean {
    return (
      group?.id !== undefined &&
      this.map().layerController.getById(group.id) === group
    );
  }

  private getGroupOnMap(group: CatalogItemGroup): LayerGroup | undefined {
    const mapLayerGroup = this.store().state.get(group).mapLayerGroup;
    return this.isLayerGroupOnMap(mapLayerGroup) ? mapLayerGroup : undefined;
  }

  /**
   * Single source of truth of the groups state, derived from the state of
   * their layers: not added, partially added (added = false) or fully added.
   */
  private refreshGroupsState() {
    const state = this.store().state;
    this.store()
      .all()
      .filter((item) => this.isGroup(item))
      .forEach((group) => {
        const layers = ((group as CatalogItemGroup).items ?? []).filter(
          (item) => this.isLayer(item)
        );
        const addedCount = layers.filter(
          (layer) => state.get(layer).added
        ).length;
        const current = state.get(group);
        const changes: Partial<CatalogItemState> = {
          added: layers.length > 0 && addedCount === layers.length,
          partiallyAdded: addedCount > 0 && addedCount < layers.length,
          mapLayerGroup: this.getGroupOnMap(group as CatalogItemGroup)
        };
        const hasChanged = (
          Object.keys(changes) as (keyof CatalogItemState)[]
        ).some((key) => current[key] !== changes[key]);
        if (hasChanged) {
          state.update(group, changes);
        }
      });
  }
}
