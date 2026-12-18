import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideMockTranslation } from '@igo2/core/language';

import { OSMDataSource } from '../../datasource/shared/datasources/osm-datasource';
import { LayerService } from '../../layer/shared/layer.service';
import { IgoMap } from '../../map/shared/map';
import { CatalogItemLayer, CatalogItemType } from '../shared';
import { CatalogBrowserLayerComponent } from './catalog-browser-layer.component';

describe('CatalogBrowserLayerComponent', () => {
  let fixture: ComponentFixture<CatalogBrowserLayerComponent>;
  let component: CatalogBrowserLayerComponent;
  let igoMap: IgoMap;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogBrowserLayerComponent],
      providers: [provideMockTranslation()]
    }).compileComponents();

    igoMap = new IgoMap();
    fixture = TestBed.createComponent(CatalogBrowserLayerComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('layer', {
      id: 'l1',
      title: 'l1',
      type: CatalogItemType.Layer,
      options: { id: 'l1', title: 'l1' }
    } as CatalogItemLayer);
    fixture.componentRef.setInput('map', igoMap);
  });

  it('should find a layer restored from a shared link by its source id', () => {
    // A layer restored from a link has a generated id, not the catalog one
    const layer = TestBed.inject(LayerService).createLayer({
      id: 'generated-id',
      title: 'l1',
      source: new OSMDataSource({ type: 'osm', id: 'l1' })
    });
    igoMap.layerController.add(layer);
    layer.isInResolutionsRange = true;

    fixture.detectChanges();
    component.isVisible();

    expect(component.isVisible$.value).toBe(true);
  });
});
