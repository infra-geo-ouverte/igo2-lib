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
  let createAsyncLayer: (options: unknown) => Observable<Layer | undefined>;

  const click = () => new Event('click');
  const state = () => store.state;
  const tree = () => igoMap.layerController.treeLayers;
  const mapGroup = () => tree()[0] as LayerGroup;
  const childrenIds = (layerGroup: LayerGroup) =>
    layerGroup.children.map((child) => child.id);

  const createLayer = (options: { id: string; title: string }): Layer =>
    layerService.createLayer({
      ...options,
      source: new OSMDataSource({ type: 'osm', id: options.id })
    });

  const createCatalogLayer = (id: string) =>
    ({
      id,
      title: id,
      type: CatalogItemType.Layer,
      options: { id, title: id, sourceOptions: { type: 'osm' } }
    }) as CatalogItemLayer;

  const toggleLayer = (layer: CatalogItemLayer, added: boolean) =>
    component.onLayerAddedChange({ added, layer, event: click() });

  const toggleGroup = (added: boolean, target = group) =>
    component.onGroupAddedChange({ added, group: target, event: click() });

  const loadOnDemand = () => {
    const loaded = new Subject<void>();
    createAsyncLayer = (options) =>
      loaded.pipe(
        take(1),
        map(() => createLayer(options as { id: string; title: string }))
      );
    return loaded;
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogBrowserComponent],
      providers: [provideMockTranslation()]
    }).compileComponents();

    layerService = TestBed.inject(LayerService);
    createAsyncLayer = (options) =>
      of(createLayer(options as { id: string; title: string }));
    vi.spyOn(layerService, 'createAsyncLayer').mockImplementation((options) =>
      createAsyncLayer(options)
    );

    igoMap = new IgoMap();
    catalogLayers = ['l1', 'l2', 'l3'].map(createCatalogLayer);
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

    expect(tree()).toHaveLength(1);
    expect(mapGroup().title).toBe('Group');
    expect(mapGroup().saveableOptions.id).toBe('catalog-group_c1_g1');
    expect(childrenIds(mapGroup())).toEqual(['l1', 'l2', 'l3']);
    catalogLayers.forEach((layer) =>
      expect(state().get(layer).added).toBe(true)
    );
  });

  it('should move a layer already on the map into the group', () => {
    toggleLayer(catalogLayers[1], true);
    expect(tree()).toHaveLength(1);

    toggleGroup(true);

    expect(tree()).toHaveLength(1);
    expect([...childrenIds(mapGroup())].sort()).toEqual(['l1', 'l2', 'l3']);
  });

  it('should complete the existing group when it was partially removed', () => {
    toggleGroup(true);
    const initialGroup = mapGroup();

    toggleLayer(catalogLayers[1], false);
    expect(childrenIds(initialGroup)).toEqual(['l1', 'l3']);

    toggleGroup(true);

    expect(tree()).toEqual([initialGroup]);
    expect([...childrenIds(initialGroup)].sort()).toEqual(['l1', 'l2', 'l3']);
  });

  it('should only keep the available layers', () => {
    createAsyncLayer = (options) => {
      const { id, title } = options as { id: string; title: string };
      return of(id === 'l3' ? undefined : createLayer({ id, title }));
    };

    toggleGroup(true);

    expect(childrenIds(mapGroup())).toEqual(['l1', 'l2']);
    expect(state().get(catalogLayers[2]).added).toBe(false);
  });

  it('should not leave an empty group when every layer fails', () => {
    createAsyncLayer = () => throwError(() => new Error('failure'));

    toggleGroup(true);

    expect(tree()).toHaveLength(0);
    catalogLayers.forEach((layer) =>
      expect(state().get(layer).added).toBe(false)
    );
  });

  it('should wait for the loading to end before removing the group', () => {
    const loaded = loadOnDemand();

    toggleGroup(true);
    expect(tree()).toHaveLength(0);
    toggleGroup(false);
    loaded.next();

    expect(tree()).toHaveLength(0);
    catalogLayers.forEach((layer) =>
      expect(state().get(layer).added).toBe(false)
    );
  });

  it('should still remove layers after a failed loading', () => {
    createAsyncLayer = () => throwError(() => new Error('failure'));
    toggleGroup(true);

    createAsyncLayer = (options) =>
      of(createLayer(options as { id: string; title: string }));
    toggleLayer(catalogLayers[0], true);
    toggleLayer(catalogLayers[0], false);

    expect(igoMap.layerController.getById('l1')).toBeUndefined();
  });

  it('should handle several groups loading at the same time', () => {
    const second: CatalogItemGroup = {
      id: 'g2',
      title: 'Second',
      type: CatalogItemType.Group,
      items: [createCatalogLayer('l4')]
    };
    store.insert(second);
    const loaded = loadOnDemand();

    toggleGroup(true);
    toggleGroup(true, second);
    loaded.next();

    expect(tree()).toHaveLength(2);
    expect(state().get(second.items![0]).added).toBe(true);
  });

  it('should keep the layers that do not belong to the catalog group', () => {
    toggleGroup(true);
    const initialGroup = mapGroup();
    const independent = createLayer({
      id: 'independent',
      title: 'independent'
    });
    igoMap.layerController.add(independent);
    igoMap.layerController.moveInside(initialGroup, independent);
    expect(childrenIds(initialGroup)).toContain('independent');

    toggleGroup(false);

    expect(igoMap.layerController.getById('l1')).toBeUndefined();
    expect(tree()).toEqual([initialGroup]);
    expect(childrenIds(initialGroup)).toEqual(['independent']);
  });
});
