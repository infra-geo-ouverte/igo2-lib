import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EntityStateManager } from '@igo2/common/entity';
import { provideMockTranslation } from '@igo2/core/language';

import { IgoMap } from '../../map/shared/map';
import {
  Catalog,
  CatalogItem,
  CatalogItemGroup,
  CatalogItemLayer,
  CatalogItemState,
  CatalogItemType
} from '../shared';
import { CatalogBrowserGroupComponent } from './catalog-browser-group.component';

describe('CatalogBrowserGroupComponent', () => {
  let fixture: ComponentFixture<CatalogBrowserGroupComponent>;
  let component: CatalogBrowserGroupComponent;
  let state: EntityStateManager<CatalogItem, CatalogItemState>;
  let layers: CatalogItemLayer[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CatalogBrowserGroupComponent],
      providers: [provideMockTranslation()]
    }).compileComponents();

    layers = ['l1', 'l2'].map(
      (id) =>
        ({
          id,
          title: id,
          type: CatalogItemType.Layer,
          options: { id, title: id }
        }) as CatalogItemLayer
    );
    const group: CatalogItemGroup = {
      id: 'g1',
      title: 'Group',
      type: CatalogItemType.Group,
      items: layers
    };
    state = new EntityStateManager<CatalogItem, CatalogItemState>();

    fixture = TestBed.createComponent(CatalogBrowserGroupComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('catalog', { id: 'c1' } as Catalog);
    fixture.componentRef.setInput('group', group);
    fixture.componentRef.setInput('map', new IgoMap());
    fixture.componentRef.setInput('state', state);
    fixture.detectChanges();
  });

  it('should distinguish a group not added, partially added and fully added', () => {
    expect(component.status$.value).toBe('none');
    expect(component.added$.value).toBe(false);

    state.update(layers[0], { added: true });
    expect(component.status$.value).toBe('partial');
    expect(component.added$.value).toBe(false);

    state.update(layers[1], { added: true });
    expect(component.status$.value).toBe('complete');
    expect(component.added$.value).toBe(true);
  });

  it('should show a distinct icon to complete a partially added group', () => {
    const icon = () =>
      fixture.nativeElement
        .querySelector('[matListItemMeta] button mat-icon')
        .textContent.trim();

    expect(icon()).toBe('add');

    state.update(layers[0], { added: true });
    fixture.detectChanges();
    expect(icon()).toBe('playlist_add');

    state.update(layers[1], { added: true });
    fixture.detectChanges();
    expect(icon()).toBe('delete');
  });

  it('should not ask the parent to add or remove the group when layers are toggled one by one', () => {
    const emitted = vi.fn();
    component.addedChange.subscribe(emitted);

    state.updateMany(layers, { added: true });
    state.updateMany(layers, { added: false });

    expect(emitted).not.toHaveBeenCalled();
  });
});
