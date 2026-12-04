import Feature from 'ol/Feature';
import type Geometry from 'ol/geom/Geometry';
import LineString from 'ol/geom/LineString';
import Point from 'ol/geom/Point';
import Polygon from 'ol/geom/Polygon';
import { flatStyleLikeToStyleFunction } from 'ol/render/canvas/style';
import type Style from 'ol/style/Style';

import { randomOlFlatStyle } from './style.utils';

describe('randomOlFlatStyle', () => {
  it('should apply geometry-specific flat styles', () => {
    const styleFunction = flatStyleLikeToStyleFunction(randomOlFlatStyle());

    expect(
      stylesFor(new Point([0, 0]), styleFunction)[0].getImage()
    ).toBeTruthy();

    const lineStyle = stylesFor(
      new LineString([
        [0, 0],
        [1, 1]
      ]),
      styleFunction
    )[0];
    expect(lineStyle.getStroke()).toBeTruthy();
    expect(lineStyle.getImage()).toBeNull();
    expect(lineStyle.getFill()).toBeNull();

    const polygonStyle = stylesFor(
      new Polygon([
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0]
        ]
      ]),
      styleFunction
    )[0];
    expect(polygonStyle.getStroke()).toBeTruthy();
    expect(polygonStyle.getFill()).toBeTruthy();
    expect(polygonStyle.getImage()).toBeNull();
  });
});

function stylesFor(
  geometry: Geometry,
  styleFunction: ReturnType<typeof flatStyleLikeToStyleFunction>
): Style[] {
  const styles = styleFunction(new Feature(geometry), 1);
  if (!Array.isArray(styles)) {
    throw new Error('Expected the flat style to return an array of styles');
  }
  return styles;
}
