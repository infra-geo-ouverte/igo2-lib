import { Component, computed, inject, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';

import { IgoLanguageModule } from '@igo2/core/language';
import { SearchSourceService, sourceCanSearch } from '@igo2/geo';

import { ToolState } from '../../tool/tool.state';

type MapEmptyActionId = 'searchResults' | 'catalog' | 'contextManager';

interface MapEmptyAction {
  readonly id: MapEmptyActionId;
  readonly icon: string;
  readonly labelKey: string;
}

const MAP_EMPTY_ACTIONS: Record<MapEmptyActionId, MapEmptyAction> = {
  searchResults: {
    id: 'searchResults',
    icon: 'search',
    labelKey: 'igo.integration.tools.searchResults'
  },
  catalog: {
    id: 'catalog',
    icon: 'library_add',
    labelKey: 'igo.integration.tools.catalog'
  },
  contextManager: {
    id: 'contextManager',
    icon: 'star',
    labelKey: 'igo.integration.tools.contexts'
  }
};

@Component({
  selector: 'igo-map-empty-actions',
  templateUrl: './map-empty-actions.component.html',
  styleUrls: ['./map-empty-actions.component.scss'],
  imports: [MatIconModule, MatListModule, IgoLanguageModule]
})
export class MapEmptyActionsComponent {
  private readonly toolState = inject(ToolState);
  private readonly searchSourceService = inject(SearchSourceService);

  readonly layerAdditionAllowed = input(true);

  readonly availableActions = computed<readonly MapEmptyAction[]>(() => {
    if (!this.layerAdditionAllowed()) {
      return [];
    }

    const toolbar = this.toolState.toolbox.getToolbar();
    const actions: MapEmptyAction[] = [];

    const hasSearchResults =
      toolbar.indexOf('searchResults') !== -1 &&
      this.searchSourceService
        .getSources()
        .filter(sourceCanSearch)
        .some((source) => source.available && source.getType() === 'Layer');

    if (hasSearchResults) {
      actions.push(MAP_EMPTY_ACTIONS.searchResults);
    }
    if (toolbar.indexOf('catalog') !== -1) {
      actions.push(MAP_EMPTY_ACTIONS.catalog);
    }
    if (toolbar.indexOf('contextManager') !== -1) {
      actions.push(MAP_EMPTY_ACTIONS.contextManager);
    }

    return actions;
  });

  activateAction(action: MapEmptyActionId): void {
    this.toolState.toolbox.activateTool(action);
  }
}
