import OlMap from 'ol/Map';
import OlMapBrowserEvent from 'ol/MapBrowserEvent';
import OlDraw from 'ol/interaction/Draw';

import { DrawControl } from './draw';

describe('DrawControl', () => {
  it('only starts drawing from the primary pointer action', () => {
    const map = new OlMap();
    const control = new DrawControl({ geometryType: 'Point' });
    control.setOlMap(map);

    const interaction = map
      .getInteractions()
      .getArray()
      .find((candidate): candidate is OlDraw => candidate instanceof OlDraw);

    expect(interaction).toBeDefined();

    const rightPointer = new PointerEvent('pointerdown', {
      button: 2,
      isPrimary: true,
      pointerId: 1
    });
    const rightEvent = new OlMapBrowserEvent('pointerdown', map, rightPointer);
    rightEvent.pixel = [0, 0];

    expect(interaction!.handleDownEvent(rightEvent)).toBe(false);

    const leftPointer = new PointerEvent('pointerdown', {
      button: 0,
      isPrimary: true,
      pointerId: 1
    });
    const leftEvent = new OlMapBrowserEvent('pointerdown', map, leftPointer);
    leftEvent.pixel = [0, 0];

    expect(interaction!.handleDownEvent(leftEvent)).toBe(true);

    control.setOlMap(undefined);
  });
});
