import { EntityState } from '@igo2/common/entity';

import type { LayerGroup } from '../../layer/shared/layers/layer-group';
import { TooltipType } from '../../layer/shared/layers/layer.interface';
import { QueryFormat } from '../../query/shared/query.enums';
import { MetadataLayerOptions } from './../../metadata/shared/metadata.interface';
import {
  CatalogItemType,
  CatalogQueryFormatTypes,
  TypeCatalogStrings
} from './catalog.enum';

export interface AddedChangeEmitter {
  added: boolean;
  layer: CatalogItemLayer;
  event: Event;
}
export interface AddedChangeGroupEmitter {
  added: boolean;
  group: CatalogItemGroup;
  event: Event;
}

export interface ICatalog {
  id: string;
  title?: string;
  url: string;
  removable?: boolean;
  externalProvider?: boolean;
  items?: CatalogItem[];
  type?: TypeCatalogStrings;
  version?: string;
  matrixSet?: string;
  forcedProperties?: ForcedProperty[];
  requestEncoding?: string;
  regFilters?: string[];
  groupImpose?: CatalogItemGroup; // only use by ICompositeCatalog object (id, title, sortDirection?)
  groupSeparator?: string;
  queryFormat?: QueryFormat | CatalogQueryFormatTypes;
  queryParams?: Record<string, string>;
  sourceOptions?: Record<string, any>;
  tooltipType?: TooltipType.ABSTRACT | TooltipType.TITLE;
  sortDirection?: 'asc' | 'desc';
  setCrossOriginAnonymous?: boolean;
  showLegend?: boolean;
}

export interface ForcedProperty {
  layerName: any;
  title?: string;
  metadataUrl?: string;
  metadataAbstract?: string;
  metadataAbstractAll?: string;
  metadataUrlAll?: string;
}

export interface ICompositeCatalog extends Omit<ICatalog, 'url'> {
  composite: ICatalog[];
}

export interface CatalogItem {
  id: string;
  title: string;
  type?: CatalogItemType;
  address?: string;
  externalProvider?: boolean;
}

export interface CatalogItemLayer<
  L = MetadataLayerOptions
> extends CatalogItem {
  options: L;
}

export interface CatalogItemGroup extends CatalogItem {
  items?: CatalogItem[];
  sortDirection?: 'asc' | 'desc'; // use with groupImpose and ICompositeCatalog
}

export interface CatalogItemState extends EntityState {
  /** For a group, whether all its layers are added to the map */
  added?: boolean;
  /** Group only: some, but not all, of its layers are added to the map */
  partiallyAdded?: boolean;
  /** Group only: an operation on the group is in progress */
  pending?: boolean;
  /** Group only: the LayerGroup created on the map for this catalog group */
  mapLayerGroup?: LayerGroup;
}

export interface CatalogServiceOptions {
  /** @deprecated Use baselayers instead*/
  baseLayers?: boolean;
  baselayers?: boolean;
  /** @deprecated Not used anymore*/
  emailAddress?: string;
  url?: string;
  sources?: (ICatalog | ICompositeCatalog)[];
  /** @deprecated Use url instead */
  sourcesUrl?: string;
}

export interface WmtsCapabilities {
  Contents: {
    Layer: WmtsCapabilityLayer[];
  };
  ServiceIdentification?: {
    Abstract?: string;
  };
}

export interface WmtsCapabilityLayer {
  Identifier: string;
  Title?: string;
}

export interface WmsCapabilityLayer {
  Name?: string;
  Title: string;
  Abstract?: string;
  Layer?: WmsCapabilityLayer[];
  DataURL?: { OnlineResource: string }[];
  MinScaleDenominator?: number;
  MaxScaleDenominator?: number;
  EX_GeographicBoundingBox?: number[];
  Style?: WmsStyle[];
  Dimension?: WmsDimension[];
  queryable?: boolean;
  KeywordList?: string[];
}

export interface WmsStyle {
  Name: string;
  Title: string;
}

export interface WmsDimension {
  values?: string;
  default?: string;
}
