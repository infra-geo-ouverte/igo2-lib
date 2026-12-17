import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EntityStore } from '@igo2/common/entity';
import { provideMockTranslation } from '@igo2/core/language';

import { Observable, Subject, map, of, take, throwError } from 'rxjs';

import { OSMDataSource } from '../../datasource/shared/datasources/osm-datasource';
import { LayerService } from '../../layer/shared/layer.service';
import { Layer, LayerGroup } from '../../layer/shared/layers';
import { IgoMap } from '../../map/shared/map';
import {
  Catalog,
  CatalogItem,
  CatalogItemGroup,
  CatalogItemLayer,
  CatalogItemState,
  CatalogItemType
} from '../shared';
import { CatalogBrowserComponent } from './catalog-browser.component';

describe('CatalogBrowserComponent', () => {
  let fixture: ComponentFixture<CatalogBrowserComponent>;
  let component: CatalogBrowserComponent;
  let layerService: LayerService;
  let igoMap: IgoMap;
  let store: EntityStore<CatalogItem, CatalogItemState>;
  let catalogLayers: CatalogItemLayer[];
  let group: CatalogItemGroup;
  let createAsyncLayer: (options: any) => Observable<Layer | undefined>;

  const click = () => new Event('click');
  const state = () => store.state;
  const mapGroup = () => state().get(group).mapLayerGroup as LayerGroup;
  const childrenIds = (layerGroup: LayerGroup) =>
    layerGroup.children.map((child) => child.id);

  const createLayer = (options: any): Layer =>
    layerService.createLayer({ ...options, source: new OSMDataSource() });

  const toggleLayer = (layer: CatalogItemLayer, added: boolean) =>
    component.onLayerAddedChange({ added, layer, event: click() });

  const toggleGroup = (added: boolean) =>
    component.onGroupAddedChange({ added, group, event: click() });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogBrowserComponent],
      providers: [provideMockTranslation()]
    }).compileComponents();

    layerService = TestBed.inject(LayerService);
    createAsyncLayer = (options) => of(createLayer(options));
    vi.spyOn(layerService, 'createAsyncLayer').mockImplementation((options) =>
      createAsyncLayer(options)
    );

    igoMap = new IgoMap();
    catalogLayers = ['l1', 'l2', 'l3'].map((id) => ({
      id,
      title: id,
      type: CatalogItemType.Layer,
      options: { id, title: id, sourceOptions: { type: 'osm' } }
    })) as CatalogItemLayer[];
    group = {
      id: 'g1',
      title: 'Group',
      type: CatalogItemType.Group,
      items: catalogLayers
    };
    store = new EntityStore<CatalogItem, CatalogItemState>([group]);

    fixture = TestBed.createComponent(CatalogBrowserComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalog', { id: 'c1' } as Catalog);
    fixture.componentRef.setInput('store', store);
    fixture.componentRef.setInput('map', igoMap);
    fixture.detectChanges();
  });

  it('should add the layers of a group inside a layer group, in the catalog order', () => {
    toggleGroup(true);

    expect(igoMap.layerController.treeLayers).toEqual([mapGroup()]);
    expect(mapGroup().title).toBe('Group');
    expect(childrenIds(mapGroup())).toEqual(['l1', 'l2', 'l3']);
    expect(state().get(group)).toMatchObject({
      added: true,
      partiallyAdded: false,
      pending: false
    });
  });

  it('should move a layer already on the map into the group', () => {
    toggleLayer(catalogLayers[1], true);
    expect(igoMap.layerController.treeLayers).toHaveLength(1);

    toggleGroup(true);

    expect(igoMap.layerController.treeLayers).toEqual([mapGroup()]);
    expect([...childrenIds(mapGroup())].sort()).toEqual(['l1', 'l2', 'l3']);
    expect(state().get(group).added).toBe(true);
  });

  it('should complete the existing group when it was partially removed', () => {
    toggleGroup(true);
    const initialGroup = mapGroup();

    toggleLayer(catalogLayers[1], false);
    expect(state().get(group)).toMatchObject({
      added: false,
      partiallyAdded: true
    });

    toggleGroup(true);

    expect(mapGroup()).toBe(initialGroup);
    expect(igoMap.layerController.treeLayers).toEqual([initialGroup]);
    expect([...childrenIds(initialGroup)].sort()).toEqual(['l1', 'l2', 'l3']);
    expect(state().get(group).added).toBe(true);
  });

  it('should flag the group as partially added when a layer is unavailable', () => {
    createAsyncLayer = (options) =>
      of(options.id === 'l3' ? undefined : createLayer(options));

    toggleGroup(true);

    expect(childrenIds(mapGroup())).toEqual(['l1', 'l2']);
    expect(state().get(group)).toMatchObject({
      added: false,
      partiallyAdded: true,
      pending: false
    });
    expect(state().get(catalogLayers[2]).added).toBe(false);
  });

  it('should not add anything and release the group when the creation fails', () => {
    createAsyncLayer = () => throwError(() => new Error('failure'));

    toggleGroup(true);

    expect(igoMap.layerController.treeLayers).toHaveLength(0);
    expect(state().get(group)).toMatchObject({
      added: false,
      pending: false
    });
  });

  it('should wait for the loading to end before removing the group', () => {
    const loaded = new Subject<void>();
    createAsyncLayer = (options) =>
      loaded.pipe(
        take(1),
        map(() => createLayer(options))
      );

    toggleGroup(true);
    toggleGroup(false);
    expect(state().get(group).pending).toBe(true);

    loaded.next();

    expect(igoMap.layerController.treeLayers).toHaveLength(0);
    expect(state().get(group)).toMatchObject({ added: false, pending: false });
  });

  it('should handle several groups loading at the same time', () => {
    const second: CatalogItemGroup = {
      id: 'g2',
      title: 'Second',
      type: CatalogItemType.Group,
      items: [
        {
          id: 'l4',
          title: 'l4',
          type: CatalogItemType.Layer,
          options: { id: 'l4', title: 'l4', sourceOptions: { type: 'osm' } }
        } as CatalogItemLayer
      ]
    };
    store.insert(second);
    const loaded = new Subject<void>();
    createAsyncLayer = (options) =>
      loaded.pipe(
        take(1),
        map(() => createLayer(options))
      );

    toggleGroup(true);
    component.onGroupAddedChange({
      added: true,
      group: second,
      event: click()
    });
    loaded.next();

    expect(igoMap.layerController.treeLayers).toHaveLength(2);
    expect(state().get(group).added).toBe(true);
    expect(state().get(second).added).toBe(true);
  });

  it('should not remove the layers that do not belong to the catalog group', () => {
    toggleGroup(true);
    const independent = createLayer({
      id: 'independent',
      title: 'independent'
    });
    igoMap.layerController.add(independent);
    igoMap.layerController.moveInside(mapGroup(), independent);

    toggleGroup(false);

    expect(igoMap.layerController.getById('l1')).toBeUndefined();
    expect(igoMap.layerController.treeLayers).toEqual([independent]);
    expect(state().get(group).added).toBe(false);
  });
});
