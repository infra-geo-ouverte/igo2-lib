import { TestBed } from '@angular/core/testing';

import { Tool, ToolService } from '@igo2/common/tool';
import { ContextService, ContextsList, DetailedContext } from '@igo2/context';

import { BehaviorSubject } from 'rxjs';

import { ToolState } from '../tool/tool.state';
import { ContextState } from './context.state';

describe('ContextState', () => {
  const mapTool: Tool = {
    name: 'mapTools',
    title: 'igo.integration.tools.map'
  };
  let contexts$: BehaviorSubject<ContextsList>;
  let context$: BehaviorSubject<DetailedContext | undefined>;
  let toolboxTools: Tool[];

  beforeEach(() => {
    contexts$ = new BehaviorSubject<ContextsList>({ ours: [] });
    context$ = new BehaviorSubject<DetailedContext | undefined>(undefined);
    toolboxTools = [];

    TestBed.configureTestingModule({
      providers: [
        {
          provide: ContextService,
          useValue: {
            contexts$,
            context$,
            toolsChanged$: new BehaviorSubject<DetailedContext | undefined>(
              undefined
            ),
            setTools: () => undefined,
            setToolbar: () => undefined
          }
        },
        {
          provide: ToolService,
          useValue: {
            getTool: (name: string) =>
              name === mapTool.name ? mapTool : undefined
          }
        },
        {
          provide: ToolState,
          useValue: {
            toolbox: {
              setTools: (tools: Tool[]) => {
                toolboxTools = tools;
              },
              setToolbar: () => undefined
            }
          }
        }
      ]
    });
  });

  it('uses the loaded context title from the context list for map tools', () => {
    TestBed.inject(ContextState);
    contexts$.next({ ours: [{ uri: '_default', title: 'Simple' }] });
    context$.next({ uri: '_default', tools: [{ name: 'mapTools' }] });

    expect(toolboxTools[0].title).toBe('Simple');
  });

  it('updates the map tool title when the context list loads afterward', () => {
    TestBed.inject(ContextState);
    context$.next({ uri: '_default', tools: [{ name: 'mapTools' }] });

    expect(toolboxTools[0].title).toBe('igo.integration.tools.map');

    contexts$.next({ ours: [{ uri: '_default', title: 'Simple' }] });

    expect(toolboxTools[0].title).toBe('Simple');
  });

  it('prefers the loaded context title and keeps the existing title as fallback', () => {
    TestBed.inject(ContextState);
    context$.next({
      uri: 'remote',
      title: 'Remote context',
      tools: [{ name: 'mapTools' }]
    });

    expect(toolboxTools[0].title).toBe('Remote context');

    context$.next({ uri: 'untitled', tools: [{ name: 'mapTools' }] });

    expect(toolboxTools[0].title).toBe('igo.integration.tools.map');
  });
});
