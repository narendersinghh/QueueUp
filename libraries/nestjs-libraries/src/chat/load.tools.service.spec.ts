import { describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', () => ({
  pStore: undefined,
}));

import { RequestContext } from '@mastra/core/di';
import { LoadToolsService } from '@gitroom/nestjs-libraries/chat/load.tools.service';

const services = {
  getLinkableSocialsIntegrations: () => ['bluesky'],
  getAllVideos: () => [],
};
const service = new LoadToolsService({
  get: (tool: any) => new tool(services, services),
} as any);
const creativeTools = [
  'creativeClientsTool',
  'creativeListTool',
  'creativeSubmitTool',
];

describe('the tools of the assistant', () => {
  it('has nothing to post with for a designer or content creator', async () => {
    const requestContext = new RequestContext<any>();
    requestContext.set('creativeViewer', { creativeOnly: true });
    const agent = await service.agent();
    const tools = await agent.listTools({ requestContext });
    // a new tool is only theirs when it is added here on purpose
    expect(Object.keys(tools).sort()).toEqual([
      ...creativeTools,
      'designImageTool',
      'designStatusTool',
      'generateImageTool',
    ]);
    expect(await agent.getInstructions({ requestContext })).toContain(
      'can not publish'
    );
  });

  it('has the tools of Canva only for someone who connected it', async () => {
    const agent = await service.agent();
    const canva = ['canvaSearchTool', 'canvaCreateTool', 'canvaMediaTool'];
    for (const viewer of [undefined, { creativeOnly: true }]) {
      const requestContext = new RequestContext<any>();
      requestContext.set('creativeViewer', viewer);
      requestContext.set('connections', ['canva']);
      expect(Object.keys(await agent.listTools({ requestContext }))).toEqual(
        expect.arrayContaining(canva)
      );
      expect(await agent.getInstructions({ requestContext })).toContain(
        'connected Canva'
      );
    }
    for (const names of [
      Object.keys(await agent.listTools()),
      service.coreToolNames(),
    ]) {
      expect(names.filter((p) => canva.includes(p))).toEqual([]);
    }
  });

  it('keeps the tools of everyone else, also over MCP', async () => {
    const tools = Object.keys(await (await service.agent()).listTools());
    expect(tools).toContain('integrationSchedulePostTool');
    expect(tools).toContain('generateImageTool');
    for (const all of [
      tools,
      service.coreToolNames(),
      Object.keys(await service.loadTools(true)),
    ]) {
      expect(all).not.toEqual(expect.arrayContaining([creativeTools[0]]));
      expect(all.filter((p) => creativeTools.includes(p))).toEqual([]);
    }
  });
});
