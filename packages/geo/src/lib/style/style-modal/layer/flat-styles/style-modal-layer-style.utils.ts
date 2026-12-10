import { asArray as colorAsArray, toString } from 'ol/color';
import type { Type } from 'ol/geom/Geometry';
import type { FlatStyle, FlatStyleLike, Rule } from 'ol/style/flat';

import type { StyleModalLayerData } from '../../shared/style-modal.interface';

export const DEFAULT_STYLE_MODAL_LAYER_DATA = {
  fillColor: 'rgba(255,255,255,0.4)',
  strokeColor: 'rgba(143,7,7,1)',
  strokeWidth: 3,
  field: '_mapTitle',
  radius: 3
};

type FlatGeometryType = 'Point' | 'LineString' | 'Polygon';

export function getStyleModalLayerData(
  style: FlatStyleLike,
  geometry: Type | undefined
): StyleModalLayerData {
  const flatStyle = getFlatStyle(style, getFlatGeometryType(geometry));
  if (!flatStyle) {
    return {};
  }

  const data: StyleModalLayerData = {
    field: extractPropertyName(flatStyle['text-value'])
  };

  switch (geometry) {
    case 'Point':
    case 'MultiPoint':
      data.fillColor = styleColor(
        flatStyle['circle-fill-color'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.fillColor
      );
      data.strokeColor = styleColor(
        flatStyle['circle-stroke-color'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeColor
      );
      data.strokeWidth = styleNumber(
        flatStyle['circle-stroke-width'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeWidth
      );
      data.radius = styleNumber(
        flatStyle['circle-radius'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.radius
      );
      break;
    case 'Circle':
    case 'Polygon':
    case 'MultiPolygon':
      data.fillColor = styleColor(
        flatStyle['fill-color'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.fillColor
      );
      data.strokeColor = styleColor(
        flatStyle['stroke-color'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeColor
      );
      data.strokeWidth = styleNumber(
        flatStyle['stroke-width'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeWidth
      );
      break;
    case 'LineString':
    case 'MultiLineString':
      data.strokeColor = styleColor(
        flatStyle['stroke-color'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeColor
      );
      data.strokeWidth = styleNumber(
        flatStyle['stroke-width'],
        DEFAULT_STYLE_MODAL_LAYER_DATA.strokeWidth
      );
      break;
  }

  return data;
}

export function updateStyleModalLayer(
  style: FlatStyleLike,
  data: StyleModalLayerData,
  geometry: Type | undefined
): FlatStyleLike {
  const geometryType = getFlatGeometryType(geometry);
  if (!Array.isArray(style)) {
    return updateFlatStyle(style, data, geometryType, true);
  }

  if (!isRuleArray(style)) {
    const targetIndex = findFlatStyleIndex(style, geometryType);
    return style.map((flatStyle, index) =>
      index === targetIndex
        ? updateFlatStyle(flatStyle, data, geometryType, false)
        : updateTextField(flatStyle, data.field)
    );
  }

  const matchingIndex = geometryType
    ? style.findIndex((rule) => ruleMatchesGeometry(rule, geometryType))
    : -1;
  const genericIndex =
    matchingIndex < 0
      ? style.findIndex((rule) => !rule.filter && !rule.else)
      : -1;
  const targetIndex =
    matchingIndex >= 0
      ? matchingIndex
      : genericIndex >= 0
        ? genericIndex
        : geometryType
          ? -1
          : 0;

  const updatedRules = style.map((rule, index) =>
    index === targetIndex
      ? {
          ...rule,
          style: updateRuleStyle(
            rule.style,
            data,
            geometryType,
            matchingIndex < 0 || !rule.filter
          )
        }
      : updateRuleTextField(rule, data.field)
  );

  if (targetIndex >= 0 || !geometryType) {
    return updatedRules;
  }

  const newRule: Rule = {
    filter: ['==', ['geometry-type'], geometryType],
    style: updateFlatStyle({}, data, geometryType, false)
  };
  const elseIndex = updatedRules.findIndex((rule) => rule.else);
  return elseIndex < 0
    ? [...updatedRules, newRule]
    : [
        ...updatedRules.slice(0, elseIndex),
        newRule,
        ...updatedRules.slice(elseIndex)
      ];
}

function getFlatStyle(
  style: FlatStyleLike,
  geometryType: FlatGeometryType | undefined
): FlatStyle | undefined {
  if (!Array.isArray(style)) {
    return style;
  }

  if (!isRuleArray(style)) {
    const index = findFlatStyleIndex(style, geometryType);
    return index < 0 ? undefined : style[index];
  }

  const rule =
    (geometryType &&
      style.find((candidate) =>
        ruleMatchesGeometry(candidate, geometryType)
      )) ??
    style.find((candidate) => !candidate.filter && !candidate.else) ??
    (geometryType ? undefined : style[0]);
  if (!rule) {
    return undefined;
  }
  if (!Array.isArray(rule.style)) {
    return rule.style;
  }
  if (rule.style.length === 0) {
    return undefined;
  }

  const index = findFlatStyleIndex(rule.style, geometryType);
  return rule.style[index];
}

function getFlatGeometryType(
  geometry: Type | undefined
): FlatGeometryType | undefined {
  switch (geometry) {
    case 'Point':
    case 'MultiPoint':
      return 'Point';
    case 'LineString':
    case 'MultiLineString':
      return 'LineString';
    case 'Circle':
    case 'Polygon':
    case 'MultiPolygon':
      return 'Polygon';
    default:
      return undefined;
  }
}

function isRuleArray(styles: FlatStyle[] | Rule[]): styles is Rule[] {
  return styles.every(
    (style): style is Rule =>
      typeof style === 'object' && style !== null && 'style' in style
  );
}

function findFlatStyleIndex(
  styles: FlatStyle[],
  geometryType: FlatGeometryType | undefined
): number {
  if (styles.length === 0) {
    return -1;
  }
  if (!geometryType) {
    return 0;
  }

  const index = styles.findIndex((style) => {
    switch (geometryType) {
      case 'Point':
        return (
          style['circle-radius'] !== undefined ||
          style['icon-src'] !== undefined
        );
      case 'LineString':
        return (
          style['stroke-color'] !== undefined &&
          style['fill-color'] === undefined
        );
      case 'Polygon':
        return style['fill-color'] !== undefined;
    }
  });
  return index < 0 ? 0 : index;
}

function ruleMatchesGeometry(
  rule: Rule,
  geometryType: FlatGeometryType
): boolean {
  return filterMatchesGeometry(rule.filter, geometryType);
}

function filterMatchesGeometry(
  filter: unknown,
  geometryType: FlatGeometryType
): boolean {
  if (!Array.isArray(filter)) {
    return false;
  }
  if (
    filter[0] === '==' &&
    Array.isArray(filter[1]) &&
    filter[1][0] === 'geometry-type' &&
    filter[2] === geometryType
  ) {
    return true;
  }
  return (
    filter[0] === 'all' &&
    filter
      .slice(1)
      .some((condition) => filterMatchesGeometry(condition, geometryType))
  );
}

function updateRuleTextField(rule: Rule, field?: string): Rule {
  return {
    ...rule,
    style: Array.isArray(rule.style)
      ? rule.style.map((flatStyle) => updateTextField(flatStyle, field))
      : updateTextField(rule.style, field)
  };
}

function updateRuleStyle(
  style: FlatStyle | FlatStyle[],
  data: StyleModalLayerData,
  geometryType: FlatGeometryType | undefined,
  applyAllGeometryStyles: boolean
): FlatStyle | FlatStyle[] {
  if (!Array.isArray(style)) {
    return updateFlatStyle(style, data, geometryType, applyAllGeometryStyles);
  }
  const index = findFlatStyleIndex(style, geometryType);
  return style.map((flatStyle, styleIndex) =>
    styleIndex === index
      ? updateFlatStyle(flatStyle, data, geometryType, applyAllGeometryStyles)
      : updateTextField(flatStyle, data.field)
  );
}

function updateFlatStyle(
  flatStyle: FlatStyle,
  data: StyleModalLayerData,
  geometryType: FlatGeometryType | undefined,
  applyAllGeometryStyles: boolean
): FlatStyle {
  const updated: FlatStyle = updateTextField(flatStyle, data.field);
  if (applyAllGeometryStyles || !geometryType) {
    return {
      ...updated,
      'stroke-color': data.strokeColor,
      'stroke-width': data.strokeWidth,
      'fill-color': data.fillColor,
      'circle-radius': data.radius,
      'circle-stroke-color': data.strokeColor,
      'circle-stroke-width': data.strokeWidth,
      'circle-fill-color': data.fillColor
    };
  }

  switch (geometryType) {
    case 'Point':
      return {
        ...updated,
        'circle-radius': data.radius,
        'circle-stroke-color': data.strokeColor,
        'circle-stroke-width': data.strokeWidth,
        'circle-fill-color': data.fillColor
      };
    case 'LineString':
      return {
        ...updated,
        'stroke-color': data.strokeColor,
        'stroke-width': data.strokeWidth
      };
    case 'Polygon':
      return {
        ...updated,
        'stroke-color': data.strokeColor,
        'stroke-width': data.strokeWidth,
        'fill-color': data.fillColor
      };
  }
}

function updateTextField(flatStyle: FlatStyle, field?: string): FlatStyle {
  return {
    ...flatStyle,
    'text-value': field ? ['string', ['get', field], ''] : ''
  };
}

function extractPropertyName(expression: unknown): string | undefined {
  if (!Array.isArray(expression)) {
    return undefined;
  }
  for (const item of expression) {
    if (Array.isArray(item) && item[0] === 'get' && item[1]) {
      return item[1];
    }
    if (Array.isArray(item)) {
      const propertyName = extractPropertyName(item);
      if (propertyName) {
        return propertyName;
      }
    }
  }
  return undefined;
}

function styleColor(value: unknown, fallback: string): string {
  if (typeof value === 'string') {
    return toString(colorAsArray(value));
  }
  if (isNumberArray(value)) {
    return toString(colorAsArray(value));
  }
  return fallback;
}

function styleNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' ? value : fallback;
}

function isNumberArray(value: unknown): value is number[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'number')
  );
}
