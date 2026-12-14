import type { AnyLayer } from '../any-layer';
import type { Layer } from '../layer';
import {
  LayersLinkProperties,
  LinkedProperties
} from './linked-layer.interface';
import { isLayerLinkedTogether } from './linked-layer.utils';

describe('isLayerLinkedTogether', () => {
  const createLayer = (
    id: string,
    linkedLayers: Layer['options']['linkedLayers']
  ) =>
    ({
      id,
      type: 'vector',
      options: { id, linkedLayers }
    }) as unknown as Layer;

  const route = createLayer('route', { linkId: 'route' });

  it('should not link a master and its child on a property not in the link', () => {
    const stops = createLayer('stops', {
      linkId: 'stops',
      links: [{ linkedIds: ['route'], syncedDelete: true, properties: [] }]
    });

    expect(
      isLayerLinkedTogether(
        stops,
        route,
        [stops, route],
        LinkedProperties.ZINDEX
      )
    ).toBe(false);
  });

  it('should not link a master without links to an unrelated linked layer', () => {
    const workspaceLayer = createLayer('wks', { linkId: 'wks', links: [] });

    expect(
      isLayerLinkedTogether(
        workspaceLayer,
        route,
        [workspaceLayer, route],
        LinkedProperties.ZINDEX
      )
    ).toBe(false);
  });

  it('should link a master and its child on a property in the link', () => {
    const stops = createLayer('stops', {
      linkId: 'stops',
      links: [
        {
          linkedIds: ['route'],
          syncedDelete: true,
          properties: [LinkedProperties.ZINDEX]
        }
      ]
    });

    expect(
      isLayerLinkedTogether(
        stops,
        route,
        [stops, route],
        LinkedProperties.ZINDEX
      )
    ).toBe(true);
  });

  const link = (
    linkedIds: string[],
    properties: LinkedProperties[]
  ): LayersLinkProperties => ({
    linkedIds,
    syncedDelete: true,
    properties
  });
  const { ZINDEX, VISIBLE } = LinkedProperties;

  describe('layers that are not linked', () => {
    const master = createLayer('master', {
      linkId: 'master',
      links: [link(['route'], [ZINDEX])]
    });

    it('should return false when the first layer has no linkedLayers', () => {
      const plain = createLayer('plain', undefined);

      expect(isLayerLinkedTogether(plain, route, [plain, route], ZINDEX)).toBe(
        false
      );
    });

    it('should return false when the second layer has no linkedLayers', () => {
      const plain = createLayer('plain', undefined);

      expect(
        isLayerLinkedTogether(master, plain, [master, plain], ZINDEX)
      ).toBe(false);
    });

    it('should return false when a layer is a group', () => {
      const group = {
        id: 'group',
        type: 'group',
        options: { id: 'group' }
      } as unknown as AnyLayer;

      expect(
        isLayerLinkedTogether(master, group, [master, group], ZINDEX)
      ).toBe(false);
      expect(
        isLayerLinkedTogether(group, master, [group, master], ZINDEX)
      ).toBe(false);
    });
  });

  describe('master and child', () => {
    it('should link whichever order the master and its child are given', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['route'], [ZINDEX])]
      });
      const layers = [master, route];

      expect(isLayerLinkedTogether(master, route, layers, ZINDEX)).toBe(true);
      expect(isLayerLinkedTogether(route, master, layers, ZINDEX)).toBe(true);
    });

    it('should not link when the property is missing, whichever order', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['route'], [VISIBLE])]
      });
      const layers = [master, route];

      expect(isLayerLinkedTogether(master, route, layers, ZINDEX)).toBe(false);
      expect(isLayerLinkedTogether(route, master, layers, ZINDEX)).toBe(false);
    });

    it('should not link when the master has no links, whichever order', () => {
      const master = createLayer('master', { linkId: 'master', links: [] });
      const layers = [master, route];

      expect(isLayerLinkedTogether(master, route, layers, ZINDEX)).toBe(false);
      expect(isLayerLinkedTogether(route, master, layers, ZINDEX)).toBe(false);
    });

    it('should not link when the links target another layer', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['other'], [ZINDEX])]
      });

      expect(
        isLayerLinkedTogether(master, route, [master, route], ZINDEX)
      ).toBe(false);
    });

    it('should link when only one of several links has the property', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['route'], [VISIBLE]), link(['route'], [ZINDEX])]
      });

      expect(
        isLayerLinkedTogether(master, route, [master, route], ZINDEX)
      ).toBe(true);
    });

    it('should ignore the links of other children', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['other'], [ZINDEX]), link(['route'], [VISIBLE])]
      });

      expect(
        isLayerLinkedTogether(master, route, [master, route], ZINDEX)
      ).toBe(false);
    });

    it('should link on any property when none is requested', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['route'], [])]
      });

      expect(isLayerLinkedTogether(master, route, [master, route])).toBe(true);
    });

    it('should not link on any property when the child is not targeted', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['other'], [VISIBLE])]
      });

      expect(isLayerLinkedTogether(master, route, [master, route])).toBe(false);
    });

    it('should link two masters when the first one targets the second', () => {
      const first = createLayer('first', {
        linkId: 'first',
        links: [link(['second'], [ZINDEX])]
      });
      const second = createLayer('second', { linkId: 'second', links: [] });

      expect(
        isLayerLinkedTogether(first, second, [first, second], ZINDEX)
      ).toBe(true);
    });
  });

  describe('siblings of the same master', () => {
    const a = createLayer('a', { linkId: 'a' });
    const b = createLayer('b', { linkId: 'b' });

    it('should link siblings that share a link with the property', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['a', 'b'], [ZINDEX])]
      });

      expect(isLayerLinkedTogether(a, b, [master, a, b], ZINDEX)).toBe(true);
    });

    it('should not link siblings that are in separate links', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['a'], [ZINDEX]), link(['b'], [ZINDEX])]
      });

      expect(isLayerLinkedTogether(a, b, [master, a, b], ZINDEX)).toBe(false);
    });

    it('should not link siblings when the property is missing', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['a', 'b'], [VISIBLE])]
      });

      expect(isLayerLinkedTogether(a, b, [master, a, b], ZINDEX)).toBe(false);
    });

    it('should link siblings on any property when none is requested', () => {
      const master = createLayer('master', {
        linkId: 'master',
        links: [link(['a', 'b'], [VISIBLE])]
      });

      expect(isLayerLinkedTogether(a, b, [master, a, b])).toBe(true);
    });

    it('should not link siblings of different masters', () => {
      const masterA = createLayer('masterA', {
        linkId: 'masterA',
        links: [link(['a'], [ZINDEX])]
      });
      const masterB = createLayer('masterB', {
        linkId: 'masterB',
        links: [link(['b'], [ZINDEX])]
      });

      expect(
        isLayerLinkedTogether(a, b, [masterA, masterB, a, b], ZINDEX)
      ).toBe(false);
    });

    it('should not link a child with a sibling that has another master', () => {
      const masterA = createLayer('masterA', {
        linkId: 'masterA',
        links: [link(['a'], [ZINDEX])]
      });

      expect(isLayerLinkedTogether(a, b, [masterA, a, b], ZINDEX)).toBe(false);
    });
  });
});
