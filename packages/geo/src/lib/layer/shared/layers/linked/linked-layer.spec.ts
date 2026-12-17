import type { Layer } from '../layer';
import { Linked } from './linked-layer';

function createLayer(
  id: string,
  linkedLayers: Layer['options']['linkedLayers']
): Layer {
  return { id, options: { linkedLayers } } as unknown as Layer;
}

describe('Linked', () => {
  const child = createLayer('child', { linkId: 'child-link' });
  const master = createLayer('master', {
    linkId: 'master-link',
    links: [{ linkedIds: ['child-link'], properties: [], syncedDelete: true }]
  });

  beforeEach(() => {
    child.linkMaster = undefined;
    (master as unknown as { map: unknown }).map = {
      layerController: { all: [master, child] }
    };
  });

  it('should set the master on a child added before its master', () => {
    const link = new Linked(master);

    expect(link.children).toContain(child);
    expect(child.linkMaster).toBe(link);
  });

  it('should detect synchronized deletion from the child', () => {
    const link = new Linked(master);

    expect(link.hasSyncDeletion(child)).toBe(true);
  });

  it('should clear the master of a removed child', () => {
    const link = new Linked(master);

    link.remove(child);

    expect(link.children).not.toContain(child);
    expect(child.linkMaster).toBeUndefined();
  });
});
