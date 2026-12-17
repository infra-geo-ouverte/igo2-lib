import { AsyncPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  inject,
  input,
  model,
  output
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatTooltipModule } from '@angular/material/tooltip';

import { CollapseDirective } from '@igo2/common/collapsible';
import type { EntityStateManager } from '@igo2/common/entity';
import { EntityStore } from '@igo2/common/entity';
import { ListItemDirective } from '@igo2/common/list';
import { IgoLanguageModule } from '@igo2/core/language';

import { BehaviorSubject } from 'rxjs';

import { IgoMap } from '../../map/shared/map';
import {
  AddedChangeEmitter,
  AddedChangeGroupEmitter,
  Catalog,
  CatalogItem,
  CatalogItemGroup,
  CatalogItemState,
  CatalogItemType
} from '../shared';
import { CatalogBrowserLayerComponent } from './catalog-browser-layer.component';

/**
 * Catalog browser group item
 */
@Component({
  selector: 'igo-catalog-browser-group',
  templateUrl: './catalog-browser-group.component.html',
  styleUrls: ['./catalog-browser-group.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatListModule,
    MatIconModule,
    CollapseDirective,
    MatTooltipModule,
    MatButtonModule,
    CatalogBrowserLayerComponent,
    ListItemDirective,
    AsyncPipe,
    IgoLanguageModule
  ]
})
export class CatalogBrowserGroupComponent implements OnInit, OnDestroy {
  /**
   * Group's items store
   * @internal
   */
  store = new EntityStore<CatalogItem, CatalogItemState>([]);

  /**
   * Whether all the layers of the group are added
   * @internal
   */
  added$ = new BehaviorSubject<boolean>(false);
  /**
   * Whether none, some (the group can be completed) or all the layers are added
   * @internal
   */
  status$ = new BehaviorSubject<'none' | 'partial' | 'complete'>('none');
  preview$ = new BehaviorSubject<boolean>(false);
  private destroyRef = inject(DestroyRef);
  /**
   * Whether the toggle button is disabled
   * @internal
   */
  disabled$ = new BehaviorSubject<boolean>(false);

  /**
   * Catalog
   */
  readonly catalog = input.required<Catalog>();

  /**
   * Catalog group
   */
  readonly group = input.required<CatalogItemGroup>();

  readonly map = input.required<IgoMap>();

  /**
   * Whether the group is collapsed
   */
  readonly collapsed = model(true);

  readonly resolution = input<number>();

  readonly catalogAllowLegend = input(false);

  /**
   * Whether the group can be toggled when it's collapsed
   */
  readonly toggleCollapsed = input(true);

  /**
   * Parent catalog's items store state. Groups share a unique
   * EntityState that tracks the group and it's layers state (whether they are added or not).
   * Sharing a unique state would also allow us to expand this component to allow
   * the selection of a layer while unselecting any layer already selected in another group.
   * This could be useful to display some layer info before adding it, for example.
   */
  readonly state =
    input.required<EntityStateManager<CatalogItem, CatalogItemState>>();

  /**
   * Event emitted when the add/remove button of the group is clicked
   */
  readonly addedChange = output<AddedChangeGroupEmitter>();

  /**
   * Event emitted when the add/remove button of a layer is clicked
   */
  readonly layerAddedChange = output<AddedChangeEmitter>();

  /**
   * @internal
   */
  get title(): string {
    return this.group().title;
  }

  /**
   * @internal
   */
  ngOnInit() {
    const group = this.group();
    this.store.load(group.items ?? []);
    this.state()
      .change$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.evaluateAdded());
    this.evaluateDisabled(this.collapsed());
    if (group.sortDirection !== undefined) {
      this.store.view.sort({
        direction: group.sortDirection,
        valueAccessor: (item: CatalogItem) => item.title
      });
    }
  }

  ngOnDestroy() {
    this.store.destroy();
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
   * On toggle button click, emit the added change event
   * @internal
   */
  onToggleClick(event: Event) {
    this.added$.value ? this.remove(event) : this.add(event);
  }

  /**
   * On toggle button click, emit the added change event
   * @internal
   */
  onToggleCollapsed(collapsed: boolean) {
    this.collapsed.set(collapsed);
    this.evaluateDisabled(collapsed);
  }

  /**
   * @internal
   * @param event Layer added change event
   */
  onLayerAddedChange(event: AddedChangeEmitter) {
    this.layerAddedChange.emit(event);
  }

  /**
   * Emit added change event with added = true
   */
  private add(event: Event) {
    this.addedChange.emit({
      added: true,
      group: this.group(),
      event
    });
  }

  /**
   * Emit added change event with added = false
   */
  private remove(event: Event) {
    this.addedChange.emit({
      added: false,
      group: this.group(),
      event
    });
  }

  onLayerPreview(event: boolean) {
    this.preview$.next(event);
  }

  /**
   * Whether none, some or all the layers of the group are added. The layers
   * state is the only source of truth.
   */
  private evaluateAdded() {
    const layers = this.store.all();
    const addedCount = layers.filter(
      (item: CatalogItem) => this.state().get(item).added === true
    ).length;
    this.status$.next(
      addedCount === 0
        ? 'none'
        : addedCount === layers.length
          ? 'complete'
          : 'partial'
    );
    this.added$.next(this.status$.value === 'complete');
  }

  private evaluateDisabled(collapsed: boolean) {
    let disabled = false;
    if (this.toggleCollapsed() === false) {
      disabled = collapsed;
    }
    this.disabled$.next(disabled);
  }

  onTitleClick() {
    this.collapsed.set(!this.collapsed());
  }
}
