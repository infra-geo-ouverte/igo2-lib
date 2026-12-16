import { Injectable, inject } from '@angular/core';

import { Tool, ToolService } from '@igo2/common/tool';
import { ContextService, DetailedContext } from '@igo2/context';
import { ObjectUtils } from '@igo2/utils';

import { BehaviorSubject } from 'rxjs';

import { ToolState } from '../tool/tool.state';

/**
 * Service that holds the state of the context module
 */
@Injectable({
  providedIn: 'root'
})
export class ContextState {
  private contextService = inject(ContextService);
  private toolService = inject(ToolService);
  private toolState = inject(ToolState);

  /**
   * Observable of the active context
   */
  context$ = new BehaviorSubject<DetailedContext | undefined>(undefined);

  constructor() {
    this.contextService.context$.subscribe((context) => {
      this.onContextChange(context);
    });
    this.contextService.toolsChanged$.subscribe((context) => {
      if (context) {
        this.updateTools(context);
      }
    });
    this.contextService.contexts$.subscribe(() => {
      const context = this.context$.value;
      if (context) {
        this.updateTools(context);
      }
    });
  }

  /**
   * Set the active context
   * @param context Detailed context
   */
  private setContext(context: DetailedContext) {
    this.updateTools(context);
    this.context$.next(context);
  }

  /**
   * Update the tool state with the context's tools
   * @param context Detailed context
   */
  private updateTools(context: DetailedContext) {
    const toolbox = this.toolState.toolbox;
    const contextTitle = this.getContextTitle(context);

    const tools: Tool[] = [];
    const contextTools = context.tools || [];
    contextTools.forEach((contextTool) => {
      const contextToolFormated = ObjectUtils.removeNull(contextTool);
      const baseTool = this.toolService.getTool(contextToolFormated.name);
      if (baseTool === undefined) {
        return;
      }

      const options = Object.assign(
        {},
        baseTool.options || {},
        contextToolFormated.options || {}
      );
      const tool = Object.assign({}, baseTool, contextToolFormated, {
        options
      });
      if (tool.name === 'mapTools' && contextTitle) {
        tool.title = contextTitle;
      }
      tools.push(tool);
    });

    tools.forEach((tool) => {
      if (tool.parent) {
        const parentIndex = tools.findIndex((el) => el.name === tool.parent);
        if (parentIndex !== -1) {
          tools[parentIndex].children = [];
          tools[parentIndex].children.push(tool.name);
        }
      }
    });

    toolbox.setTools(tools);
    toolbox.setToolbar(context.toolbar || []);

    // TODO: This is a patch so the context service can work without
    // injecting the ToolState or without being completely refactored
    this.contextService.setTools([...tools]);
    this.contextService.setToolbar(context.toolbar || []);
  }

  private getContextTitle(context: DetailedContext): string | undefined {
    const contexts = this.contextService.contexts$.value;
    const listedContext = [
      ...contexts.ours,
      ...(contexts.shared || []),
      ...(contexts.public || [])
    ].find(
      (candidate) =>
        (context.uri && candidate.uri === context.uri) ||
        (context.id !== undefined && candidate.id === context.id)
    );

    return context.title || listedContext?.title;
  }

  /**
   * Set a new context and update the tool state
   * @param context Detailed context
   */
  private onContextChange(context: DetailedContext | undefined) {
    if (context === undefined) {
      return;
    }
    this.setContext(context);
  }
}
