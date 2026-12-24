import {
  Logger,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Post,
  Put,
  Req,
  Res,
  Query,
  Param,
} from '@nestjs/common';
import {
  CopilotRuntime,
  OpenAIAdapter,
  copilotRuntimeNodeHttpEndpoint,
} from '@copilotkit/runtime';
import { GetOrgFromRequest } from '@gitroom/nestjs-libraries/user/org.from.request';
import { GetUserFromRequest } from '@gitroom/nestjs-libraries/user/user.from.request';
import { Organization, User } from '@prisma/client';
import { SubscriptionService } from '@gitroom/nestjs-libraries/database/prisma/subscriptions/subscription.service';
import { CanvaService } from '@gitroom/nestjs-libraries/database/prisma/canva/canva.service';
import { CreativeDesignsService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creative.designs.service';
import { MastraAgent } from '@ag-ui/mastra';
import { MastraService } from '@gitroom/nestjs-libraries/chat/mastra.service';
import { RenameThreadDto } from '@gitroom/nestjs-libraries/dtos/copilot/rename.thread.dto';
import {
  aiClient,
  aiLanguageModel,
  getAiConnection,
  getImageConnection,
  isAiConfigured,
} from '@gitroom/nestjs-libraries/openai/ai.connection';
import {
  CreativeViewer,
  GetCreativeViewer,
} from '@gitroom/nestjs-libraries/user/creative.member';
import { Request, Response } from 'express';
import { RequestContext } from '@mastra/core/di';
import { CheckPolicies } from '@gitroom/backend/services/auth/permissions/permissions.ability';
import { AuthorizationActions, Sections } from '@gitroom/backend/services/auth/permissions/permission.exception.class';

// the service and model chosen in Settings → AI assistant
class AiAdapter extends OpenAIAdapter {
  constructor() {
    super({ openai: aiClient() as any, model: getAiConnection()!.model });
  }

  override getLanguageModel() {
    return aiLanguageModel() as any;
  }
}

export type ChannelsContext = {
  integrations: string;
  organization: string;
  ui: string;
  userId: string;
  // the client and the channels the content is for
  brief: string;
  // the accounts of this user that the assistant can work in
  connections: string[];
  // only set for a graphic designer or content creator
  creativeViewer: CreativeViewer;
};

// The chats of the managers are shared by the organization, a graphic designer
// or content creator only has their own, also apart from the chats of a super
// admin who views the app as them
const chatsOf = (viewer: CreativeViewer) =>
  viewer.creativeOnly
    ? [viewer.orgId, viewer.userId, viewer.viewedBy].filter(Boolean).join(':')
    : viewer.orgId;

// The page sends the whole chat with every message. The assistant has it saved
// already, but would add what it does not recognize, such as the results of its
// tools, again every time. Only the last message and its answer are new.
export const onlyNewMessages = <T extends { role: string }>(messages: T[]) =>
  messages.slice(Math.max(messages.map((p) => p.role).lastIndexOf('user'), 0));

// The runtime keeps the running and latest chats of everyone in one place,
// without an owner. Each owner gets a part of their own, so nobody can read or
// stop the chat of someone else with its id.
const { runner } = new CopilotRuntime().instance;
export const runnerOf = (owner: string, remembers = false): typeof runner => {
  const own = <T extends { threadId: string }>(request: T): T => ({
    ...request,
    threadId: `${owner}|${request.threadId}`,
  });
  return {
    run: (request) => {
      if (remembers) {
        // here, the runtime works with a copy of the agent
        request.agent.use((input, next) =>
          next.run({ ...input, messages: onlyNewMessages(input.messages) })
        );
      }
      return runner.run(own(request));
    },
    connect: (request) => runner.connect(own(request)),
    isRunning: (request) => runner.isRunning(own(request)),
    stop: (request) => runner.stop(own(request)),
  };
};

// What the pages use. The runtime can do more, such as listing and clearing the
// chats of the whole server.
const allowedMethods = ['info', 'agent/run', 'agent/connect', 'agent/stop'];
export const assertMethod = (req: Request) => {
  if (!allowedMethods.includes(req.body?.method)) {
    throw new ForbiddenException('Not available');
  }
};

// the copilot runtime writes its own CORS headers on the response, keep them aligned with main.ts
const copilotCors = () => ({
  origin: [
    process.env.FRONTEND_URL,
    'http://localhost:6274',
    ...(process.env.MAIN_URL ? [process.env.MAIN_URL] : []),
  ],
  credentials: !process.env.NOT_SECURED,
});

@Controller('/copilot')
export class CopilotController {
  constructor(
    private _subscriptionService: SubscriptionService,
    private _mastraService: MastraService,
    private _canvaService: CanvaService,
    private _designsService: CreativeDesignsService
  ) {}
  @Post('/chat')
  chatAgent(
    @Req() req: Request,
    @Res() res: Response,
    @GetCreativeViewer() viewer: CreativeViewer
  ) {
    assertMethod(req);
    if (!isAiConfigured()) {
      Logger.warn('AI is not configured, chat functionality will not work');
      // expected without a key, not an error for the error log
      // @ts-ignore
      req.errorLogged = true;
      // answered, or the request (made on every page load) stays open
      res.status(503).json({ message: 'AI is not configured' });
      return;
    }

    const copilotRuntimeHandler = copilotRuntimeNodeHttpEndpoint({
      endpoint: '/copilot/chat',
      cors: copilotCors(),
      runtime: new CopilotRuntime({ runner: runnerOf(chatsOf(viewer)) }),
      serviceAdapter: new AiAdapter(),
    });

    return copilotRuntimeHandler(req, res);
  }

  @Post('/agent')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  async agent(
    @Req() req: Request,
    @Res() res: Response,
    @GetOrgFromRequest() organization: Organization,
    @GetUserFromRequest() user: User,
    @GetCreativeViewer() viewer: CreativeViewer
  ) {
    assertMethod(req);
    if (!isAiConfigured()) {
      Logger.warn('AI is not configured, chat functionality will not work');
      // expected without a key, not an error for the error log
      // @ts-ignore
      req.errorLogged = true;
      // answered, or the request (made on every page load) stays open
      res.status(503).json({ message: 'AI is not configured' });
      return;
    }
    const mastra = await this._mastraService.mastra();
    const requestContext = new RequestContext<ChannelsContext>();
    const integrations = viewer.creativeOnly
      ? []
      : req?.body?.body?.forwardedProps?.integrations || [];
    requestContext.set('integrations', integrations);
    requestContext.set(
      'brief',
      await this._designsService.getBrief(
        viewer,
        integrations.flatMap((p: { id?: string }) =>
          typeof p?.id === 'string' ? [p.id] : []
        )
      )
    );
    if (viewer.creativeOnly) {
      requestContext.set('creativeViewer', viewer);
    }

    requestContext.set('organization', JSON.stringify(organization));
    requestContext.set('ui', 'true');
    requestContext.set('userId', user.id);
    requestContext.set(
      'connections',
      // the Canva account is personal, not for who views the app as them
      // @ts-ignore
      !req.viewedBy && (await this._canvaService.isConnected(user.id))
        ? ['canva']
        : []
    );

    const agents = MastraAgent.getLocalAgents({
      resourceId: chatsOf(viewer),
      mastra,
      requestContext: requestContext as any,
    });

    const runtime = new CopilotRuntime({
      agents,
      runner: runnerOf(chatsOf(viewer), true),
    });

    const copilotRuntimeHandler = copilotRuntimeNodeHttpEndpoint({
      endpoint: '/copilot/agent',
      cors: copilotCors(),
      runtime,
      serviceAdapter: new AiAdapter(),
    });

    return copilotRuntimeHandler(req, res);
  }

  @Get('/credits')
  calculateCredits(
    @GetOrgFromRequest() organization: Organization,
    @Query('type')
    type: 'ai_images' | 'ai_videos' | 'clipping_minutes'
  ) {
    return this._subscriptionService.checkCredits(
      organization,
      type || 'ai_images'
    );
  }

  @Get('/:thread/list')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  async getMessagesList(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('thread') threadId: string
  ): Promise<any> {
    const mastra = await this._mastraService.mastra();
    const memory = await mastra.getAgent('queueup').getMemory();
    try {
      return await memory.recall({
        resourceId: chatsOf(viewer),
        threadId,
      });
    } catch (err) {
      Logger.warn(`Could not recall messages for thread ${threadId}: ${err}`);
      return { messages: [] };
    }
  }

  @Get('/list')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  async getList(@GetCreativeViewer() viewer: CreativeViewer) {
    const mastra = await this._mastraService.mastra();
    const memory = await mastra.getAgent('queueup').getMemory();
    const list = await memory.listThreads({
      filter: { resourceId: chatsOf(viewer) },
      perPage: 100000,
      page: 0,
      orderBy: { field: 'updatedAt', direction: 'DESC' },
    });

    return {
      // without a key the agent can't answer, the chat says so
      configured: isAiConfigured(),
      // some services only write
      images: !!getImageConnection(),
      threads: list.threads.map((p) => ({
        id: p.id,
        title: p.title,
        updatedAt: p.updatedAt,
      })),
    };
  }

  @Put('/:thread')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  async renameThread(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('thread') threadId: string,
    @Body() body: RenameThreadDto
  ) {
    const { memory, thread } = await this.getThread(chatsOf(viewer), threadId);
    await memory.updateThread({
      id: thread.id,
      title: body.title,
      metadata: thread.metadata || {},
    });
    return { id: thread.id, title: body.title };
  }

  @Delete('/:thread')
  @CheckPolicies([AuthorizationActions.Create, Sections.AI])
  async deleteThread(
    @GetCreativeViewer() viewer: CreativeViewer,
    @Param('thread') threadId: string
  ) {
    const { memory, thread } = await this.getThread(chatsOf(viewer), threadId);
    await memory.deleteThread(thread.id);
    return { id: thread.id };
  }

  // only a chat of this organization, or of this person
  private async getThread(resourceId: string, threadId: string) {
    const mastra = await this._mastraService.mastra();
    const memory = await mastra.getAgent('queueup').getMemory();
    const thread = await memory.getThreadById({ threadId });
    if (!thread || thread.resourceId !== resourceId) {
      throw new NotFoundException('Chat not found');
    }
    return { memory, thread };
  }
}
