import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { get: vi.fn(), set: vi.fn(), del: vi.fn() },
}));
vi.mock('@gitroom/nestjs-libraries/chat/mastra.store', () => ({ pStore: {} }));

import { INestApplication, Module, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { APP_GUARD, NestFactory } from '@nestjs/core';
import { joinPaths } from '@gitroom/nestjs-libraries/logs/activity.log.interceptor';
import {
  CreativeMemberGuard,
  creativeMemberRoutes,
} from '@gitroom/backend/services/auth/creative.member.guard';
import { ApiModule } from '@gitroom/backend/api/api.module';

const routesOf = (controller: any) =>
  Object.getOwnPropertyNames(controller.prototype)
    .map((name) => ({ name, handler: controller.prototype[name] }))
    .filter(
      ({ name, handler }) =>
        name !== 'constructor' &&
        Reflect.getMetadata(PATH_METADATA, handler) !== undefined
    )
    .map(({ name, handler }) => ({
      name,
      controller,
      route: `${
        RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler)]
      } ${joinPaths(
        Reflect.getMetadata(PATH_METADATA, controller),
        Reflect.getMetadata(PATH_METADATA, handler)
      )}`,
    }));

// the real controllers with their handlers emptied: which one answers is all
// that is looked at
const controllers: any[] = Reflect.getMetadata('controllers', ApiModule);
const allRoutes = controllers.flatMap(routesOf);

const member = (overrides: Record<string, any> = {}) => ({
  role: 'USER',
  teamRoles: ['DESIGNER'],
  customerIds: [] as string[],
  ...overrides,
});

let who: { users: any[]; isSuperAdmin?: boolean };
const request = async (method: string, path: string) => {
  const { request: send } = await import('http');
  return new Promise<{ status: number; headers: any }>((resolve, reject) => {
    // http.request sends the path as it is, fetch would normalize it
    const req = send(
      { port, method, path, host: '127.0.0.1' },
      (res) => {
        res.resume();
        res.on('end', () =>
          resolve({ status: res.statusCode!, headers: res.headers })
        );
      }
    );
    req.on('error', reject);
    req.end();
  });
};

let app: INestApplication;
let port: number;

describe('Routes of designers and content creators', () => {
  beforeAll(async () => {
    const stubs = controllers.map((controller) => {
      class Stub {}
      Reflect.defineMetadata(
        PATH_METADATA,
        Reflect.getMetadata(PATH_METADATA, controller),
        Stub
      );
      Reflect.defineMetadata('__controller__', true, Stub);
      for (const { name } of routesOf(controller)) {
        const original = controller.prototype[name];
        const handler = () => ({ ok: true });
        for (const key of [PATH_METADATA, METHOD_METADATA]) {
          Reflect.defineMetadata(
            key,
            Reflect.getMetadata(key, original),
            handler
          );
        }
        (Stub.prototype as any)[name] = handler;
      }
      return Stub;
    });

    class TestModule {}
    Module({
      controllers: stubs,
      providers: [{ provide: APP_GUARD, useClass: CreativeMemberGuard }],
    })(TestModule);

    app = await NestFactory.create(TestModule, { logger: false });
    app.use((req: any, res: any, next: any) => {
      req.org = { id: 'org', users: who.users };
      req.user = { id: 'me', isSuperAdmin: who.isSuperAdmin };
      next();
    });
    await app.listen(0, '127.0.0.1');
    port = app.getHttpServer().address().port;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('every allowed route exists', () => {
    const routes = allRoutes.map((p) => p.route);
    for (const route of creativeMemberRoutes) {
      expect(routes).toContain(route);
    }
  });

  it('refuses every route that is not on the list', async () => {
    who = { users: [member()] };
    expect(allRoutes.length).toBeGreaterThan(150);
    const open = new Set<string>();
    for (const { controller, name, route } of allRoutes) {
      const allowed = (() => {
        try {
          return new CreativeMemberGuard().canActivate({
            getType: () => 'http',
            getClass: () => controller,
            getHandler: () => controller.prototype[name],
            switchToHttp: () => ({
              getRequest: () => ({ org: who, user: { id: 'me' } }),
            }),
          } as any);
        } catch (err) {
          return false;
        }
      })();
      if (allowed) {
        open.add(route);
      }
    }
    expect(
      [...open].filter((p) => !/^[A-Z]+ \/creatives(\/|$)/.test(p)).sort()
    ).toEqual([...creativeMemberRoutes].sort());
  });

  it.each([
    ['GET', '/user/self'],
    ['GET', '/user/self/'],
    ['GET', '/USER/Self?x=1'],
    ['POST', '/user/join-org'],
    ['GET', '/notifications/list'],
    ['POST', '/media/upload-simple'],
    ['POST', '/media/create-multipart-upload'],
    ['GET', '/media/some-id/status'],
    ['POST', '/logs/errors/client'],
    ['GET', '/creatives'],
    ['POST', '/copilot/agent'],
    ['GET', '/copilot/list'],
    ['GET', '/creatives/clients'],
    ['POST', '/creatives/1/versions/2/restore'],
  ])('allows %s %s', async (method, path) => {
    who = { users: [member()] };
    expect((await request(method, path)).status).toBeLessThan(300);
  });

  it.each([
    ['GET', '/integrations/list'],
    ['GET', '/media'],
    ['GET', '/media/'],
    ['DELETE', '/media/some-id'],
    ['POST', '/media/generate-image-with-prompt'],
    ['POST', '/media/upload-from-url'],
    ['POST', '/media/upload-from-url/'],
    ['POST', '/MEDIA/Generate-Video'],
    ['POST', '/oauth/authorize'],
    ['POST', '/user/api-key/rotate'],
    ['GET', '/user/oauth-app'],
    ['GET', '/settings/team'],
    ['PUT', '/settings/team/me'],
    ['POST', '/posts'],
    ['POST', '/copilot/chat'],
    ['GET', '/copilot/credits'],
    ['POST', '/Posts/'],
    ['POST', '/%70osts'],
    ['GET', '/logs/errors'],
    ['GET', '/logs/errors/client'],
    ['GET', '/creatives/../posts'],
    ['GET', '/creatives%2F..%2Fposts/tags'],
    ['GET', '//integrations/list'],
    ['GET', '/integrations/list?x=/creatives'],
    ['HEAD', '/integrations/list'],
  ])('refuses %s %s', async (method, path) => {
    who = { users: [member()] };
    const { status, headers } = await request(method, path);
    // 404 when it is no route at all
    expect([403, 404]).toContain(status);
    // these would sign the person out or reload the app
    expect(headers.logout).toBeUndefined();
    expect(headers.reload).toBeUndefined();
  });

  it('does not restrict anyone else', async () => {
    for (const other of [
      { users: [member({ teamRoles: [] })] },
      { users: [{ role: 'USER' }] },
      { users: [member({ role: 'ADMIN' })] },
      { users: [member({ role: 'SUPERADMIN', teamRoles: [] })] },
      { users: [member()], isSuperAdmin: true },
      // the public API
      { users: [{ users: { role: 'SUPERADMIN' } }] },
    ]) {
      who = other;
      expect((await request('GET', '/integrations/list')).status).toBe(200);
    }
  });
});
