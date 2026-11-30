import { Injectable } from '@angular/core';

import { LegendRenderer } from 'geostyler-legend';
import { OlStyleParser as OpenLayersParser } from 'geostyler-openlayers-parser';
import OlFlatStyleParser from 'geostyler-openlayers-parser/dist/OlFlatStyleParser';
import SLDParser from 'geostyler-sld-parser';
import {
  Style as GsStyle,
  IconSymbolizer,
  ReadStyleResult,
  WriteStyleResult
} from 'geostyler-style';

import {
  isAnyOlStyle,
  isEngineLayerStyle,
  isOlFlatStyleLike,
  isOlStyleFunction,
  isOlStyleLike,
  isSpecificEngineLayerStyle
} from '../shared/style-ol.utils';
import {
  AnyOlStyle,
  AnyStyle,
  EngineLayerStyle,
  StyleConversionTarget,
  StyleEngine
} from '../shared/style.interface';
import { GeostylerLayerStyle } from './geostyler.interface';

@Injectable()
export class GeostylerService implements StyleEngine<GeostylerLayerStyle> {
  readonly type = 'Geostyler';

  // Reuse the parser instance instead of creating one on every call
  private readonly olParser = new OpenLayersParser();
  private readonly olFlatStyleParser = new OlFlatStyleParser();
  private readonly sldParser = new SLDParser();

  supports(options: EngineLayerStyle): options is GeostylerLayerStyle {
    return options?.type === this.type;
  }

  async getStyle(options: GeostylerLayerStyle): Promise<AnyOlStyle> {
    const writeStyleResult = await this.olParser.writeStyle(options.style);
    this.handleWarningsAndErrors(writeStyleResult);
    if (!writeStyleResult.output) {
      throw new Error('Unable to generate OpenLayers style from Geostyler.');
    }
    return writeStyleResult.output;
  }

  private async readOlStyle(options: AnyOlStyle): Promise<GsStyle> {
    let gsstyle: GsStyle;
    if (isOlFlatStyleLike(options)) {
      const olReadStyleResult = await this.olFlatStyleParser.readStyle(options);
      this.handleWarningsAndErrors(olReadStyleResult);
      if (!olReadStyleResult.output) {
        throw new Error('Unable to generate Geostyler style from OL');
      }
      gsstyle = olReadStyleResult.output as GsStyle;
    } else if (isOlStyleLike(options) && !isOlStyleFunction(options)) {
      const olReadStyleResult = await this.olParser.readStyle(options);
      this.handleWarningsAndErrors(olReadStyleResult);
      if (!olReadStyleResult.output) {
        throw new Error('Unable to generate Geostyler style from OL');
      }
      gsstyle = olReadStyleResult.output as GsStyle;
    } else {
      throw new Error('Unable to generate Geostyler style from OL');
    }
    return gsstyle;
  }

  private async getStyleAsSLD(options: GeostylerLayerStyle): Promise<string> {
    const writeStyleResult = await this.sldParser.writeStyle(options.style);
    this.handleWarningsAndErrors(writeStyleResult);
    if (!writeStyleResult.output) {
      throw new Error('Unable to generate OpenLayers style from Geostyler.');
    }
    return writeStyleResult.output;
  }

  async convertTo(
    options: AnyStyle,
    conversionTarget: StyleConversionTarget
  ): Promise<AnyStyle | string | undefined> {
    let gsStyle!: GsStyle;
    // Guards
    if (
      (isAnyOlStyle(options) && conversionTarget === 'ol') ||
      (isSpecificEngineLayerStyle(options, 'Geostyler') &&
        conversionTarget === 'Geostyler')
    ) {
      return options;
    }

    // 1st convert to GS Style
    if (isAnyOlStyle(options)) {
      gsStyle = await this.readOlStyle(options);
    } else if (isEngineLayerStyle(options) && options.type === 'Geostyler') {
      gsStyle = options.style as GsStyle;
    }
    if (!gsStyle) {
      return;
    }
    const geostylerLayerStyle: GeostylerLayerStyle = {
      type: 'Geostyler',
      style: gsStyle
    };

    // 2st convert to target Style
    switch (conversionTarget) {
      case 'Geostyler':
        return geostylerLayerStyle;
      case 'ol':
        return this.getStyle(geostylerLayerStyle);
      case 'sld':
        return this.getStyleAsSLD(geostylerLayerStyle);
    }
  }

  async getLegend(options: GeostylerLayerStyle): Promise<string | undefined> {
    const layerDescriptors = this.toLegendDescriptors(options.style);
    const computedHeight = this.computeLegendHeight(options.style);

    const renderer = new LegendRenderer({
      maxColumnWidth: 300,
      overflow: 'auto',
      styles: [layerDescriptors],
      size: [300, computedHeight],
      hideRect: true
    });
    const rendered = await renderer.renderAsImage('svg');
    const serializer = new XMLSerializer();
    const svgXmlString = serializer.serializeToString(rendered);
    return svgXmlString;
  }

  private toLegendDescriptors(style: GsStyle): GsStyle {
    return {
      name: style.name,
      rules: style.rules.map((rule) => ({
        name: rule.name,
        symbolizers: rule.symbolizers
          .filter((symb) => symb.kind !== 'Text')
          .map((symb) => {
            if (symb.kind !== 'Icon') return symb;

            const icon = symb as IconSymbolizer;
            return { ...icon, size: 15 } as IconSymbolizer;
          })
      }))
    };
  }

  private handleWarningsAndErrors(
    styleResult: WriteStyleResult | ReadStyleResult
  ) {
    if (styleResult?.warnings) {
      console.warn(styleResult.warnings);
    }
    if (styleResult?.errors) {
      throw styleResult?.errors;
    }
    if (styleResult?.unsupportedProperties) {
      console.warn(styleResult.unsupportedProperties);
    }
  }

  private computeLegendHeight(style: GsStyle): number {
    const rowHeight = 26;
    const headerHeight = 22;
    const padding = 16;

    const nbRules = style.rules.length;
    const nbNames = style.name?.length ? 1 : 0;

    const raw = padding + nbNames * headerHeight + nbRules * rowHeight;

    return Math.max(100, Math.min(900, raw));
  }
}
