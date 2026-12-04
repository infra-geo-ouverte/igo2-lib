import { Action } from '@igo2/common/action';
import {
  EntityStoreFilterCustomFuncStrategy,
  EntityStoreFilterSelectionStrategy
} from '@igo2/common/entity';
import { Widget } from '@igo2/common/widget';
import { LanguageService } from '@igo2/core/language';
import { MediaService } from '@igo2/core/media';
import { StorageService } from '@igo2/core/storage';
import {
  EditionWorkspace,
  FeatureMotion,
  FeatureStoreSelectionStrategy,
  FeatureWorkspace,
  OgcFilterableDataSourceOptions,
  WfsWorkspace,
  mapExtentStrategyActiveToolTip,
  noElementSelected
} from '@igo2/geo';

import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import moment from 'moment';
import { BehaviorSubject, map, of } from 'rxjs';

import { ToolState } from '../../tool';

export function handleZoomAuto(
  workspace: FeatureWorkspace | WfsWorkspace | EditionWorkspace,
  storageService: StorageService
) {
  const zoomStrategy = workspace.entityStore!.getStrategyOfType(
    FeatureStoreSelectionStrategy
  ) as FeatureStoreSelectionStrategy;
  zoomStrategy.setMotion(
    (storageService.get('zoomAuto') as boolean)
      ? FeatureMotion.Default
      : FeatureMotion.None
  );
}

export function getWorkspaceActions(
  workspace: FeatureWorkspace | WfsWorkspace | EditionWorkspace,
  rowsInMapExtentCheckCondition$: BehaviorSubject<boolean>,
  selectOnlyCheckCondition$: BehaviorSubject<boolean>,
  ogcFilterWidget: Widget | null | undefined,
  zoomAuto$: BehaviorSubject<boolean>,
  maximize$: BehaviorSubject<boolean>,
  storageService: StorageService,
  languageService: LanguageService,
  mediaService: MediaService,
  toolState: ToolState,
  interactiveSelectionFormWidget?: Widget
): Action[] {
  const actions: Action[] = [
    {
      id: 'zoomAuto',
      checkbox: true,
      title: 'igo.integration.workspace.zoomAuto.title',
      tooltip: 'igo.integration.workspace.zoomAuto.tooltip',
      checkCondition: zoomAuto$,
      handler: () => {
        handleZoomAuto(workspace, storageService);
        storageService.set(
          'zoomAuto',
          !storageService.get('zoomAuto') as boolean
        );
      }
    },
    {
      id: 'filterInMapExtent',
      checkbox: true,
      title: 'igo.integration.workspace.inMapExtent.title',
      tooltip: mapExtentStrategyActiveToolTip(
        workspace as FeatureWorkspace | WfsWorkspace
      ),
      checkCondition: rowsInMapExtentCheckCondition$,
      handler: () =>
        rowsInMapExtentCheckCondition$.next(
          !rowsInMapExtentCheckCondition$.value
        )
    },
    {
      id: 'selectedOnly',
      checkbox: true,
      title: 'igo.integration.workspace.selected.title',
      tooltip: 'igo.integration.workspace.selected.tooltip',
      checkCondition: selectOnlyCheckCondition$,
      handler: () =>
        selectOnlyCheckCondition$.next(!selectOnlyCheckCondition$.value)
    },
    {
      id: 'clearselection',
      icon: 'deselect',
      title: 'igo.integration.workspace.clearSelection.title',
      tooltip: 'igo.integration.workspace.clearSelection.tooltip',
      handler: (ws: FeatureWorkspace | WfsWorkspace | EditionWorkspace) => {
        ws.entityStore!.state.updateMany(ws.entityStore!.view.all(), {
          selected: false
        });
      },
      args: [workspace],
      availability: (ws: FeatureWorkspace | WfsWorkspace) =>
        noElementSelected(ws)
    },
    {
      id: 'featureDownload',
      icon: 'file_save',
      title: 'igo.integration.workspace.download.title',
      tooltip: 'igo.integration.workspace.download.tooltip',
      handler: (ws: FeatureWorkspace | WfsWorkspace | EditionWorkspace) => {
        const filterStrategy = ws.entityStore?.getStrategyOfType(
          EntityStoreFilterCustomFuncStrategy
        );
        const filterSelectionStrategy = ws.entityStore?.getStrategyOfType(
          EntityStoreFilterSelectionStrategy
        );
        const layersWithSelection = filterSelectionStrategy?.active
          ? [ws.layer.id]
          : [];
        toolState.toolToActivateFromOptions({
          tool: 'importExport',
          options: {
            layers: [ws.layer.id!],
            featureInMapExtent: filterStrategy?.active,
            layersWithSelection: layersWithSelection.filter(
              (id): id is string => id !== undefined
            )
          }
        });
      },
      args: [workspace]
    },
    {
      id: 'ogcFilter',
      icon: 'filter_alt',
      title: 'igo.integration.workspace.ogcFilter.title',
      tooltip: 'igo.integration.workspace.ogcFilter.tooltip',
      handler: (
        widget: Widget,
        ws: FeatureWorkspace | WfsWorkspace | EditionWorkspace
      ) => {
        ws.activateWidget(widget, {
          map: ws.map,
          layer: ws.layer
        });
      },
      args: [ogcFilterWidget, workspace],
      availability: (
        widget: Widget,
        ws: FeatureWorkspace | WfsWorkspace | EditionWorkspace
      ) =>
        of(
          (ws.layer.options.sourceOptions as OgcFilterableDataSourceOptions)
            ?.ogcFilters?.enabled ?? false
        )
    },
    {
      id: 'interactiveSelect',
      icon: 'select-marker',
      title: 'igo.integration.workspace.interactiveSelection.title',
      tooltip: 'igo.integration.workspace.interactiveSelection.tooltip',
      handler: (widget: Widget, ws: FeatureWorkspace | WfsWorkspace) => {
        ws.activateWidget(widget, {
          map: ws.map,
          workspace: ws
        });
      },
      args: [interactiveSelectionFormWidget, workspace]
    },
    {
      id: 'maximize',
      title: languageService.translate.instant(
        'igo.integration.workspace.maximize'
      ),
      tooltip: languageService.translate.instant(
        'igo.integration.workspace.maximizeTooltip'
      ),
      icon: 'open_in_full',
      display: () => {
        return maximize$.pipe(map((v) => !v && !mediaService.isMobile()));
      },
      handler: () => {
        if (!mediaService.isMobile()) {
          maximize$.next(true);
        }
      }
    },
    {
      id: 'standardExtent',
      title: languageService.translate.instant(
        'igo.integration.workspace.standardExtent'
      ),
      tooltip: languageService.translate.instant(
        'igo.integration.workspace.standardExtentTooltip'
      ),
      icon: 'close_fullscreen',
      display: () => {
        return maximize$.pipe(map((v) => v && !mediaService.isMobile()));
      },
      handler: () => {
        maximize$.next(false);
      }
    },
    {
      id: 'print',
      icon: 'print',
      title: 'igo.integration.workspace.print.title',
      tooltip: 'igo.integration.workspace.print.tooltip',
      handler: (ws: FeatureWorkspace | WfsWorkspace | EditionWorkspace) => {
        const title = `${ws.layer.title} (${dateTransform(
          new Date(),
          'YYYY-MM-DD-HH_mm'
        )})`;
        const doc = new jsPDF({
          orientation: 'landscape'
        });
        const totalPagesExp = '{total_pages_count_string}';
        doc.text(title, 14, 20);
        autoTable(doc, {
          startY: 25,
          tableWidth: 'wrap',
          html: '#currentWorkspaceTable',
          horizontalPageBreak: true,
          styles: { cellPadding: 0.5, minCellWidth: 20, fontSize: 6 },
          didDrawPage: (data) => {
            let str = 'Page ' + doc.getNumberOfPages();
            if (typeof doc.putTotalPages === 'function') {
              str = str + ' / ' + totalPagesExp;
            }
            doc.setFontSize(6);
            const pageSize = doc.internal.pageSize;
            const pageHeight = pageSize.height
              ? pageSize.height
              : pageSize.getHeight();
            doc.text(str, data.settings.margin.left, pageHeight - 10);
          }
        });
        if (typeof doc.putTotalPages === 'function') {
          doc.putTotalPages(totalPagesExp);
        }
        doc.save(`${title}.pdf`);
      },
      args: [workspace]
    }
  ];

  const returnActions =
    workspace.layer.options.workspace?.printable !== false
      ? actions
      : actions.filter((action) => action.id !== 'print');
  return returnActions;
}

function dateTransform(date: Date, format: string): string {
  return moment(date).format(format);
}
