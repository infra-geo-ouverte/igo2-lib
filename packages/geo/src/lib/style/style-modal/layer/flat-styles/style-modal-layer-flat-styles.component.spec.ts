import { TestBed } from '@angular/core/testing';

import { buildExpression, newEvaluationContext } from 'ol/expr/cpu';
import { StringType, newParsingContext } from 'ol/expr/expression';
import type { Rule } from 'ol/style/flat';

import { isOlFlatStyleLike } from '../../../shared/style-ol.utils';
import { StyleModalLayerFlatStylesComponent } from './style-modal-layer-flat-styles.component';

describe('StyleModalLayerFlatStylesComponent', () => {
  it('should render an empty label when the selected feature property is null', () => {
    TestBed.configureTestingModule({
      imports: [StyleModalLayerFlatStylesComponent]
    });

    const fixture = TestBed.createComponent(StyleModalLayerFlatStylesComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('style', {
      'text-font': '12px sans-serif',
      'text-value': ''
    });
    fixture.componentRef.setInput('features', []);
    fixture.detectChanges();
    component.form.get('field')?.setValue('title');

    const style = component.style();
    if (!isOlFlatStyleLike(style) || Array.isArray(style)) {
      throw new Error('Expected a flat style object');
    }
    const textValue = style['text-value'];
    if (textValue === undefined) {
      throw new Error('Expected a text-value expression');
    }

    const evaluateText = buildExpression(
      textValue,
      StringType,
      newParsingContext()
    );
    const context = newEvaluationContext();
    context.properties = { title: null };
    expect(evaluateText(context)).toBe('');
  });

  it('should update only the rule matching the predominant geometry', () => {
    const rules: Rule[] = [
      {
        filter: ['==', ['geometry-type'], 'Point'],
        style: {
          'circle-radius': 5,
          'circle-stroke-color': [25, 51, 76, 1],
          'circle-stroke-width': 2,
          'circle-fill-color': [25, 51, 76, 0.4]
        }
      },
      {
        filter: ['==', ['geometry-type'], 'LineString'],
        style: {
          'stroke-color': [25, 51, 76, 1],
          'stroke-width': 2
        }
      },
      {
        filter: ['==', ['geometry-type'], 'Polygon'],
        style: {
          'stroke-color': [25, 51, 76, 1],
          'stroke-width': 2,
          'fill-color': [25, 51, 76, 0.4]
        }
      }
    ];

    TestBed.configureTestingModule({
      imports: [StyleModalLayerFlatStylesComponent]
    });

    const fixture = TestBed.createComponent(StyleModalLayerFlatStylesComponent);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('style', rules);
    fixture.componentRef.setInput('features', []);
    component.mostFrequentGeometryType = 'MultiLineString';
    fixture.detectChanges();
    component.form.get('strokeColor')?.setValue('#112233');

    expect(
      fixture.nativeElement.querySelector('igo-style-modal-layer-line')
    ).not.toBeNull();
    expect(component.style()).toMatchObject([
      {
        style: {
          'circle-stroke-color': [25, 51, 76, 1]
        }
      },
      {
        style: {
          'stroke-color': '#112233ff',
          'stroke-width': 2
        }
      },
      {
        style: {
          'stroke-color': [25, 51, 76, 1],
          'fill-color': [25, 51, 76, 0.4]
        }
      }
    ]);
  });
});
