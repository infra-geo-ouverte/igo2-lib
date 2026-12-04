import {
  EntityRecord,
  EntityStoreFilterCustomFuncStrategy,
  EntityStoreStrategyFuncOptions,
  EntityTableButton,
  EntityTableColumn,
  EntityTableColumnRenderer,
  EntityTableTemplate
} from '@igo2/common/entity';
import { Workspace } from '@igo2/common/workspace';
import { StorageScope, StorageService } from '@igo2/core/storage';
import { ObjectUtils } from '@igo2/utils';

import olFeature from 'ol/Feature';
import type { default as OlGeometry } from 'ol/geom/Geometry';

import { Observable } from 'rxjs';
import { map, skipWhile, take } from 'rxjs/operators';

import {
  DataSourceType,
  RelationOptions,
  SourceFieldsOptionsParams
} from '../../datasource/shared/datasources/datasource.interface';
import { Feature } from '../../feature/shared/feature.interfaces';
import {
  AnyLayerItemOptions,
  LayerService,
  VectorLayer
} from '../../layer/shared';
import { IgoMap } from '../../map/shared/map';
import { generateIdFromSourceOptions } from '../../utils/id-generator';
import { EditionWorkspace } from './edition-workspace';
import { FeatureWorkspace } from './feature-workspace';
import { WfsWorkspace } from './wfs-workspace';
import { AnyWorkspace } from './workspace.interface';

export function getRowsInMapExtent(
  layerId: string,
  storageService: StorageService
): boolean {
  return (
    (storageService.get(`workspace.rowsInMapExtent.${layerId}`) as boolean) ||
    true
  );
}

export function setRowsInMapExtent(
  value: any,
  layerId: string,
  storageService: StorageService
) {
  storageService.set(
    `workspace.rowsInMapExtent.${layerId}`,
    value,
    StorageScope.SESSION
  );
}

export function getSelectedOnly(
  layerId: string,
  storageService: StorageService
): boolean {
  return (
    (storageService.get(`workspace.selectedOnly.${layerId}`) as boolean) ||
    false
  );
}

export function setSelectedOnly(
  value: any,
  layerId: string,
  storageService: StorageService
) {
  storageService.set(
    `workspace.selectedOnly.${layerId}`,
    value,
    StorageScope.SESSION
  );
}

export function mapExtentStrategyActiveToolTip(
  ws: Workspace
): Observable<string> {
  return ws
    .entityStore!.getStrategyOfType(EntityStoreFilterCustomFuncStrategy)!
    .active$.pipe(
      map((active) =>
        active
          ? 'igo.geo.workspace.inMapExtent.active.tooltip'
          : 'igo.geo.workspace.inMapExtent.inactive.tooltip'
      )
    );
}

export function noElementSelected(ws: Workspace): Observable<boolean> {
  return ws
    .entityStore!.stateView.manyBy$((record) => {
      return record.state.selected === true;
    })
    .pipe(map((entities) => entities.length >= 1));
}

export function addOrRemoveLayer(
  action: 'add' | 'remove',
  map: IgoMap,
  url: string,
  type: DataSourceType,
  layerName: string,
  layerService: LayerService
) {
  const potentialLayerOptions =
    ObjectUtils.removeUndefined<AnyLayerItemOptions>({
      sourceOptions: {
        type,
        url,
        optionsFromCapabilities: true,
        optionsFromApi: true,
        params: {
          LAYERS: type === 'wms' ? layerName : undefined,
          LAYER: type === 'wms' ? undefined : layerName
        }
      }
    });
  const layerId = generateIdFromSourceOptions(
    potentialLayerOptions.sourceOptions!
  );
  if (action === 'add') {
    potentialLayerOptions.id = layerId;
    layerService.createAsyncLayer(potentialLayerOptions).subscribe((layer) => {
      if (!layer) {
        return;
      }
      map.layersAddedByClick$.next([layer]);
      map.layerController.add(layer);
    });
  } else if (action === 'remove') {
    const toRemove = map.layerController.all.find((l) => l.id === layerId);
    if (toRemove) map.layerController.remove(toRemove);
  }
}

export function getGeoServiceAction(
  workspace: FeatureWorkspace | WfsWorkspace,
  layerService: LayerService
) {
  const geoServiceAction = [
    {
      name: 'geoServiceAction',
      title: '',
      tooltip: '',
      renderer: EntityTableColumnRenderer.ButtonGroup,
      valueAccessor: (entity: Feature, entityRecord: EntityRecord<Feature>) => {
        const geoServiceProperties = entityRecord.state.geoService;
        if (
          geoServiceProperties &&
          geoServiceProperties.haveGeoServiceProperties &&
          geoServiceProperties.url &&
          geoServiceProperties.layerName
        ) {
          if (geoServiceProperties.added) {
            return [
              {
                icon: 'delete',
                color: 'warn',
                click: () => {
                  addOrRemoveLayer(
                    'remove',
                    workspace.map,
                    geoServiceProperties.url,
                    geoServiceProperties.type,
                    geoServiceProperties.layerName,
                    layerService
                  );
                  geoServiceProperties.added = false;
                }
              } satisfies EntityTableButton<object>
            ];
          } else {
            return [
              {
                icon: 'add',
                color: 'primary',
                click: () => {
                  addOrRemoveLayer(
                    'add',
                    workspace.map,
                    geoServiceProperties.url,
                    geoServiceProperties.type,
                    geoServiceProperties.layerName,
                    layerService
                  );
                  geoServiceProperties.added = true;
                }
              } satisfies EntityTableButton<object>
            ];
          }
        } else {
          return [];
        }
      }
    }
  ];
  return geoServiceAction;
}

export function createTableTemplate(
  workspace: FeatureWorkspace | WfsWorkspace,
  layer: VectorLayer,
  layerService: LayerService,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ws$: any
) {
  const geoServiceAction = getGeoServiceAction(workspace, layerService);
  const fields = layer.dataSource.options.sourceFields || [];

  const relations = layer.dataSource.options.relations || [];

  if (fields.length === 0) {
    workspace
      .entityStore!.entities$.pipe(
        skipWhile((val) => val.length === 0),
        take(1)
      )
      .subscribe((entities) => {
        const columnsFromFeatures = getFeatureTableColumns(
          entities as Feature[]
        );
        columnsFromFeatures.unshift(
          ...(geoServiceAction as EntityTableColumn[])
        );
        workspace.meta.tableTemplate = {
          selection: true,
          sort: true,
          columns: columnsFromFeatures,
          tableHeight: '100%'
        } as EntityTableTemplate;
      });
    return;
  }
  const columns = fields.map((field: SourceFieldsOptionsParams) => {
    return {
      name: `properties.${field.name}`,
      title: field.alias ? field.alias : field.name,
      renderer: EntityTableColumnRenderer.UnsanitizedHTML,
      tooltip: field.tooltip,
      visible: field.visible,
      cellClassFunc: () => {
        const cellClass = {};
        if (field.type) {
          (cellClass as Record<string, boolean>)[`class_${field.type}`] = true;
          return cellClass;
        }
      }
    } as EntityTableColumn;
  });

  const relationsColumn = relations.map((relation: RelationOptions) => {
    return {
      name: `properties.${relation.name}`,
      title: relation.alias ? relation.alias : relation.name,
      renderer: EntityTableColumnRenderer.Icon,
      icon: relation.icon,
      parent: relation.parent,
      type: 'relation',
      tooltip: relation.tooltip,
      onClick: () => {
        ws$.next(relation.title);
      },
      cellClassFunc: () => {
        return { class_icon: true };
      }
    };
  });

  columns.push(...relationsColumn);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  columns.unshift(...(geoServiceAction as any[]));
  workspace.meta.tableTemplate = {
    selection: true,
    sort: true,
    columns,
    tableHeight: '100%'
  };
}

export function getFeatureTableColumns(
  features: Feature[]
): EntityTableColumn[] {
  const keys = new Set<string>();

  for (const feature of features) {
    const ol = feature.ol as olFeature<OlGeometry> | undefined;
    if (!ol) continue;

    for (const key of ol.getKeys()) {
      if (
        !key.startsWith('_') &&
        key !== 'geometry' &&
        key !== ol.getGeometryName() &&
        !key.match(/boundedby/gi)
      ) {
        keys.add(key);
      }
    }
  }

  return Array.from(keys, (key) => ({
    name: `properties.${key}`,
    title: key,
    renderer: EntityTableColumnRenderer.UnsanitizedHTML
  }));
}

export function createFilterInMapExtentOrResolutionStrategy(): EntityStoreFilterCustomFuncStrategy {
  const filterClauseFunc = (record: EntityRecord<object>) => {
    return (
      record.state.inMapExtent === true && record.state.inMapResolution === true
    );
  };
  return new EntityStoreFilterCustomFuncStrategy({
    filterClauseFunc
  } as EntityStoreStrategyFuncOptions);
}

export function isAnyWorkspace(workspace: unknown): workspace is AnyWorkspace {
  return (
    workspace instanceof WfsWorkspace ||
    workspace instanceof FeatureWorkspace ||
    workspace instanceof EditionWorkspace
  );
}
