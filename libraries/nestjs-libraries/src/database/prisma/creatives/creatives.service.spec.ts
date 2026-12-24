import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@gitroom/nestjs-libraries/redis/redis.service', () => ({
  ioRedis: { set: async () => 'OK' },
}));
const removeFile = vi.hoisted(() => vi.fn());
vi.mock('@gitroom/nestjs-libraries/upload/upload.factory', () => ({
  UploadFactory: { createStorage: () => ({ removeFile }) },
}));

import { CreativesRepository } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.repository';
import { CreativesService } from '@gitroom/nestjs-libraries/database/prisma/creatives/creatives.service';

const manager = {
  orgId: 'org',
  userId: 'manager',
  creativeOnly: false,
  customerIds: [] as string[],
};
const designer = {
  orgId: 'org',
  userId: 'designer',
  creativeOnly: true,
  customerIds: ['client-a'],
};

const member = (
  id: string,
  teamRoles: string[] = [],
  customerIds: string[] = []
) => ({
  role: 'USER',
  teamRoles,
  customerIds,
  user: { id, name: id, email: `${id}@example.com`, picture: null as any },
});

const row = (overrides: Record<string, any> = {}) => ({
  id: 'creative',
  title: 'Launch',
  status: 'IN_REVIEW',
  version: 3,
  customerId: 'client-a',
  createdById: 'designer',
  assigneeIds: [] as string[],
  clientVersion: null as number | null,
  customer: {
    id: 'client-a',
    name: 'Client A',
    _count: { creativeLinks: 1 },
  },
  channels: [
    { integration: { id: 'channel-a', name: 'A', customerId: 'client-a' } },
    { integration: { id: 'channel-b', name: 'B', customerId: 'client-b' } },
  ],
  versions: [{ content: 'Hello', media: [{ id: 'media' }] }],
  events: [] as any[],
  _count: { events: 0 },
  ...overrides,
});

describe('Creatives service', () => {
  const repository: Record<string, ReturnType<typeof vi.fn>> = {};
  const organization = { getMembers: vi.fn() };
  const notification = { notifyUsers: vi.fn() };
  const activity = { record: vi.fn().mockResolvedValue(undefined) };
  const service = new CreativesService(
    repository as any,
    organization as any,
    notification as any,
    activity as any
  );

  beforeEach(() => {
    Object.assign(repository, {
      getCreative: vi.fn().mockResolvedValue(row()),
      getVersions: vi.fn().mockResolvedValue([]),
      getEvents: vi.fn().mockResolvedValue([]),
      getPeople: vi.fn().mockResolvedValue([]),
      getClient: vi.fn().mockResolvedValue({ id: 'client-a' }),
      getChannels: vi.fn().mockResolvedValue([]),
      getMedia: vi.fn().mockResolvedValue([]),
      getClientLink: vi.fn().mockResolvedValue(null),
      changeStatus: vi.fn().mockResolvedValue(true),
      addVersion: vi.fn().mockResolvedValue(true),
      createCreative: vi.fn().mockResolvedValue({ id: 'creative' }),
      getSameRequest: vi.fn().mockResolvedValue(null),
      getRetentions: vi.fn().mockResolvedValue([]),
      getExpired: vi.fn().mockResolvedValue([]),
      removeFiles: vi.fn().mockResolvedValue([]),
    });
    notification.notifyUsers.mockReset().mockResolvedValue(undefined);
    organization.getMembers
      .mockReset()
      .mockResolvedValue([
        member('manager'),
        member('other-manager'),
        member('designer', ['DESIGNER'], ['client-a']),
        member('writer', ['CONTENT_CREATOR'], ['client-b']),
      ]);
  });

  describe('The page of the client', () => {
    const link = {
      id: 'link',
      organizationId: 'org',
      customerId: 'client-a',
      revokedAt: null as Date | null,
      organization: { name: 'Agency' },
      customer: { name: 'Client A', deletedAt: null as Date | null },
    };
    const event = (type: string, version: number) => ({
      id: `${type}-${version}`,
      type,
      version,
      createdAt: new Date(),
    });
    const creative = (overrides: Record<string, any> = {}) => ({
      ...row({ status: 'APPROVED', version: 3, channels: [], ...overrides }),
      versions: [
        { number: 2, content: 'Second', media: [] as any[] },
        { number: 3, content: 'Third', media: [{ id: 'm', path: '/a.png' }] },
      ],
    });
    const open = async (overrides?: Record<string, any>) => {
      repository.getClientCreatives = vi
        .fn()
        .mockResolvedValue([creative(overrides)]);
      return (await service.getClientPage('token')).creatives[0];
    };

    beforeEach(() => {
      repository.getClientLinkByToken = vi.fn().mockResolvedValue(link);
    });

    it('shows what waits for the client, never what the team works on', async () => {
      expect(await open()).toMatchObject({
        status: 'waiting',
        content: 'Third',
        canAsk: true,
        media: [{ id: '/a.png', path: '/a.png' }],
      });
      // version 3 is not approved by a manager yet
      expect(
        await open({
          status: 'IN_REVIEW',
          events: [event('CHANGES_REQUESTED', 2)],
        })
      ).toMatchObject({ status: 'changes', content: 'Second', canAsk: false });
      expect(
        await open({ events: [event('CLIENT_APPROVED', 2)] })
      ).toMatchObject({ status: 'waiting', content: 'Third' });
      expect(
        await open({ events: [event('CLIENT_APPROVED', 3)] })
      ).toMatchObject({ status: 'approved', canAsk: true });
      const seen = JSON.stringify(await open({ brief: 'secret' }));
      expect(seen).not.toContain('secret');
      expect(seen).not.toContain('designer');
    });

    it('shows a new version with what the client asked for before, and no note of the team', async () => {
      const note = (id: string, clientId: string | null, version = 2) => ({
        ...event('CHANGES_REQUESTED', version),
        id,
        clientId,
        message: `${id} message`,
      });
      const row = creative({
        status: 'IN_REVIEW',
        clientVersion: 3,
        events: [
          note('first-round', 'client-a', 1),
          note('mine', 'client-a'),
          note('mine-too', 'client-a'),
          note('manager', null),
          note('other-client', 'client-b'),
          { ...event('SUBMITTED', 3), clientId: null, message: 'designer' },
        ],
      });
      // answers with what the query asks for, like the database
      const findMany = vi.fn(async ({ where, select }: any) =>
        where.NOT
          ? []
          : [
              {
                ...row,
                events: row.events.filter(
                  (p) => p.clientId === select.events.where.clientId
                ),
              },
            ]
      );
      const real = new CreativesRepository(
        { model: { creative: { findMany } } } as any,
        ...([] as unknown as [any, any, any, any, any, any, any, any, any, any])
      );
      repository.getClientCreatives = vi.fn(real.getClientCreatives.bind(real));

      const [seen] = (await service.getClientPage('token')).creatives;
      expect(seen).toMatchObject({ status: 'waiting', version: 3, notes: [] });
      expect(seen.previousNotes).toEqual([
        { id: 'mine', message: 'mine message' },
        { id: 'mine-too', message: 'mine-too message' },
      ]);
      expect(JSON.stringify(seen)).not.toMatch(/manager|other-client|designer/);

      // an approved version came after it: that request is done
      expect(
        (
          await open({
            events: [
              event('CHANGES_REQUESTED', 1),
              event('CLIENT_APPROVED', 2),
            ],
          })
        ).previousNotes
      ).toEqual([]);
    });

    it('shows a post scheduled without the client as it goes out', async () => {
      expect(
        await open({
          status: 'SCHEDULED',
          events: [event('CHANGES_REQUESTED', 2)],
        })
      ).toMatchObject({
        status: 'scheduled',
        content: 'Third',
        canAsk: false,
        notes: [],
      });
    });

    it('does not count the approval of another client', async () => {
      const approved = async (clientId: string) => {
        repository.getCreative.mockResolvedValue(
          row({
            status: 'APPROVED',
            events: [{ ...event('CLIENT_APPROVED', 3), clientId }],
          })
        );
        return (await service.getCreative(manager, 'creative')).clientApproved;
      };
      expect(await approved('client-a')).toBe(true);
      expect(await approved('client-b')).toBe(false);
    });

    it('sends the changes back to the team, with the place on the image', async () => {
      await open();
      await service.clientRequestChanges('token', 'creative', {
        version: 3,
        message: 'Bigger logo',
        name: 'Asha',
        mediaIndex: 0,
        x: 0.5,
        y: 0.5,
      });
      expect(repository.changeStatus).toHaveBeenCalledWith(
        'org',
        'creative',
        {
          version: 3,
          statuses: ['APPROVED', 'IN_REVIEW', 'CHANGES_REQUESTED'],
          where: {
            customerId: 'client-a',
            OR: [{ status: { not: 'IN_REVIEW' } }, { clientVersion: 3 }],
          },
        },
        expect.objectContaining({ status: 'CHANGES_REQUESTED' }),
        expect.objectContaining({
          clientName: 'Asha',
          message: 'Bigger logo',
          x: 0.5,
        })
      );
      await vi.waitFor(() =>
        expect(
          notification.notifyUsers.mock.calls[0][1].map((p: any) => p.id)
        ).toEqual(['manager', 'other-manager', 'designer'])
      );
    });

    it('refuses an old version, a second approval and a link that is off', async () => {
      await open();
      const approve = (version: number) =>
        service.clientApprove('token', 'creative', { version });
      await expect(approve(2)).rejects.toThrow('in the meantime');
      await approve(3);
      await open({ events: [event('CLIENT_APPROVED', 3)] });
      await expect(approve(3)).rejects.toThrow('in the meantime');

      repository.getClientLinkByToken.mockResolvedValue({
        ...link,
        revokedAt: new Date(),
      });
      await expect(approve(3)).rejects.toThrow('turned off');
      expect(await service.getClientPage('token')).toMatchObject({
        active: false,
        clientName: null,
        creatives: [],
      });
    });

    it('hides a creative in review that nobody sent, the client cannot answer it', async () => {
      for (const clientVersion of [null, 2]) {
        expect(
          await open({ status: 'IN_REVIEW', clientVersion })
        ).toBeUndefined();
        await expect(
          service.clientApprove('token', 'creative', { version: 3 })
        ).rejects.toMatchObject({ status: 404 });
        await expect(
          service.clientRequestChanges('token', 'creative', {
            version: 3,
            message: 'x',
          })
        ).rejects.toMatchObject({ status: 404 });
      }
      expect(repository.changeStatus).not.toHaveBeenCalled();
    });

    it('approves a version in review once, without a manager', async () => {
      expect(
        await open({ status: 'IN_REVIEW', clientVersion: 3 })
      ).toMatchObject({ status: 'waiting', content: 'Third', canAsk: true });
      await service.clientApprove('token', 'creative', { version: 3 });
      expect(repository.changeStatus.mock.calls[0].slice(2)).toEqual([
        expect.objectContaining({ version: 3 }),
        { status: 'APPROVED' },
        expect.objectContaining({
          type: 'CLIENT_APPROVED',
          clientId: 'client-a',
        }),
      ]);

      // someone else answered, or it moved to another client meanwhile
      repository.changeStatus.mockResolvedValue(false);
      await expect(
        service.clientApprove('token', 'creative', { version: 3 })
      ).rejects.toMatchObject({ status: 409 });

      repository.changeStatus.mockResolvedValue(true);
      repository.getPost = vi.fn().mockResolvedValue({ group: 'group' });
      repository.getCreative.mockResolvedValue(
        row({
          status: 'APPROVED',
          clientVersion: 3,
          approvedById: null,
          events: [{ ...event('CLIENT_APPROVED', 3), clientId: 'client-a' }],
        })
      );
      expect(
        await service.scheduled(manager, 'creative', 'post')
      ).toMatchObject({ clientApproved: true, waitingForClient: false });
    });

    it('gives the link to managers only', async () => {
      await expect(service.getClientLink(designer, 'client-a')).rejects.toThrow(
        'Only a social media manager'
      );
    });
  });

  describe('Sending it to the client', () => {
    const send = (viewer = designer, version = 3) =>
      service.sendToClient(viewer, 'creative', { version });

    beforeEach(() => {
      repository.createClientLink = vi.fn().mockResolvedValue({ token: 'new' });
      repository.hadClientLink = vi.fn().mockResolvedValue(0);
      repository.updateCreative = vi.fn().mockResolvedValue(true);
    });

    it('lets a designer send the version, and keeps the link for managers', async () => {
      expect(await send()).toEqual({ token: null });
      expect(repository.createClientLink).toHaveBeenCalledTimes(1);
      expect(repository.changeStatus).toHaveBeenCalledWith(
        'org',
        'creative',
        {
          version: 3,
          statuses: ['IN_REVIEW', 'APPROVED'],
          where: { customerId: 'client-a' },
        },
        { clientVersion: 3 },
        { type: 'SENT_TO_CLIENT', createdById: 'designer' }
      );
      await vi.waitFor(() =>
        expect(
          notification.notifyUsers.mock.calls[0][1].map((p: any) => p.id)
        ).toEqual(['manager', 'other-manager'])
      );
    });

    it('gives the link again without sending it twice', async () => {
      repository.getClientLink.mockResolvedValue({ token: 'old' });
      repository.getCreative.mockResolvedValue(row({ clientVersion: 3 }));
      expect(await send(manager)).toEqual({ token: 'old' });
      expect(await send()).toEqual({ token: null });
      expect(repository.changeStatus).not.toHaveBeenCalled();
      expect(
        (await service.getCreative(designer, 'creative')).waitingForClient
      ).toBe(true);
    });

    it('only lets a manager open a page again that was turned off', async () => {
      repository.hadClientLink.mockResolvedValue(1);
      await expect(send()).rejects.toThrow('turned off');
      expect(repository.changeStatus).not.toHaveBeenCalled();
      expect(await send(manager)).toEqual({ token: 'new' });
    });

    it('refuses other clients, old versions and what is not ready', async () => {
      await expect(send(designer, 2)).rejects.toMatchObject({ status: 409 });
      for (const overrides of [
        { status: 'REQUESTED' },
        { status: 'CHANGES_REQUESTED' },
        { customerId: null, customer: null },
        { customerId: 'client-b' },
        { versions: [{ content: ' ', media: [] }] },
        { filesRemovedAt: new Date() },
        {
          events: [
            { type: 'CLIENT_APPROVED', version: 3, clientId: 'client-a' },
          ],
        },
      ]) {
        repository.getCreative.mockResolvedValue(row(overrides));
        await expect(send()).rejects.toMatchObject({ status: 400 });
      }
      // a creative of another client is not found at all
      repository.getCreative.mockResolvedValue(null);
      await expect(send()).rejects.toMatchObject({ status: 404 });
      expect(repository.changeStatus).not.toHaveBeenCalled();
      expect(repository.createClientLink).not.toHaveBeenCalled();
    });

    it('takes it back when the client changes or it is opened again', async () => {
      repository.getCreative.mockResolvedValue(row({ clientVersion: 3 }));
      await service.updateCreative(manager, 'creative', { title: 'x' });
      await service.updateCreative(manager, 'creative', {
        customerId: 'client-b',
      });
      const [same, moved] = repository.updateCreative.mock.calls.map(
        (p) => p[3]
      );
      expect(same).not.toHaveProperty('clientVersion');
      expect(moved.clientVersion).toBeNull();

      repository.getCreative.mockResolvedValue(
        row({ status: 'APPROVED', clientVersion: 3 })
      );
      await service.reopen(manager, 'creative');
      expect(repository.changeStatus.mock.calls[0][3]).toMatchObject({
        status: 'IN_REVIEW',
        clientVersion: null,
      });
    });
  });

  it('shows what happened to the post, only on channels of the client', async () => {
    const post = (id: string, customerId: string) => ({
      id,
      state: 'PUBLISHED',
      integration: { id, name: id, customerId },
    });
    repository.getPosts = vi
      .fn()
      .mockResolvedValue([post('a', 'client-a'), post('b', 'client-b')]);
    expect(await service.getCreative(designer, 'creative')).not.toHaveProperty(
      'posts'
    );
    repository.getCreative.mockResolvedValue(
      row({ status: 'SCHEDULED', postId: 'post' })
    );
    const seen = await service.getCreative(designer, 'creative');
    expect(seen.posts?.map((p) => p.id)).toEqual(['a']);
    expect(seen.postDeleted).toBe(false);

    repository.getPosts.mockResolvedValue([]);
    expect((await service.getCreative(manager, 'creative')).postDeleted).toBe(
      true
    );
    // scheduled before the post was kept, so nobody knows
    repository.getCreative.mockResolvedValue(
      row({ status: 'SCHEDULED', postGroup: 'group' })
    );
    expect((await service.getCreative(manager, 'creative')).postDeleted).toBe(
      false
    );
  });

  it('reminds the makers before the due date and the managers after it', async () => {
    const due = (hours: number, status: string) => ({
      ...row({ status, assigneeIds: ['designer'] }),
      organizationId: 'org',
      dueDate: new Date(Date.now() + hours * 3600000),
    });
    repository.getDue = vi
      .fn()
      .mockResolvedValue([
        due(5, 'REQUESTED'),
        due(5, 'IN_REVIEW'),
        due(-5, 'IN_REVIEW'),
      ]);
    await service.remindDue();
    expect(
      notification.notifyUsers.mock.calls.map(([, users, subject]) => [
        subject,
        users.map((p: any) => p.id),
      ])
    ).toEqual([
      ['A creative is due soon', ['designer']],
      ['A creative is late', ['manager', 'other-manager']],
    ]);
  });

  it('finds the requests without a person next to the own ones, when asked to', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const groupBy = vi.fn().mockResolvedValue([]);
    const real = new CreativesRepository(
      { model: { creative: { findMany, groupBy } } } as any,
      ...([] as unknown as [any, any, any, any, any, any, any, any, any, any])
    );
    const own = async (unassigned: boolean) => {
      await real.getCreatives(designer, { mine: true, unassigned }, 0, 1);
      return groupBy.mock.lastCall![0].where.AND[1].OR;
    };
    expect(await own(false)).toEqual([
      { createdById: 'designer' },
      { assigneeIds: { has: 'designer' } },
    ]);
    expect(await own(true)).toEqual([
      { createdById: 'designer' },
      { assigneeIds: { has: 'designer' } },
      { status: 'REQUESTED', assigneeIds: { isEmpty: true } },
      { versions: { some: { createdById: 'designer' } } },
    ]);
  });

  it('answers 409 when a newer version than the one looked at exists', async () => {
    await expect(
      service.approve(manager, 'creative', { version: 2 })
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      service.requestChanges(manager, 'creative', { version: 2, message: 'x' })
    ).rejects.toMatchObject({ status: 409 });
    expect(repository.changeStatus).not.toHaveBeenCalled();
  });

  it('answers 409 when a version is submitted during the approval', async () => {
    repository.changeStatus.mockResolvedValue(false);
    await expect(
      service.approve(manager, 'creative', { version: 3 })
    ).rejects.toMatchObject({ status: 409 });
    expect(notification.notifyUsers).not.toHaveBeenCalled();
  });

  it('creates the possible requests of a calendar, one message per person', async () => {
    repository.getSameRequest.mockImplementation(async (_, { title }) =>
      title === 'Old' ? { id: 'old' } : null
    );
    const request = (title: string, assigneeIds: string[]) => ({
      title,
      customerId: 'client-a',
      channelIds: [] as string[],
      assigneeIds,
      publishDate: '2027-01-01T10:00:00.000Z',
    });
    const { results } = await service.createRequests(manager, [
      request('One', ['designer']),
      request('Old', ['designer']),
      request('Wrong client', ['writer']),
      { ...request('Two', ['designer']), content: 'Ready caption' },
    ]);

    expect(results).toEqual([
      { id: 'creative', title: 'One' },
      { id: 'old', title: 'Old', duplicate: true },
      { title: 'Wrong client', error: 'writer does not work for this client' },
      { id: 'creative', title: 'Two' },
    ]);
    expect(repository.createCreative).toHaveBeenCalledTimes(2);
    expect(repository.createCreative.mock.calls[1].slice(4)).toEqual([
      undefined,
      'Ready caption',
    ]);
    await vi.waitFor(() =>
      expect(notification.notifyUsers).toHaveBeenCalledTimes(1)
    );
    expect(notification.notifyUsers.mock.calls[0][3]).toBe(
      'manager assigned you to 2 creatives: "One", "Two"'
    );
  });

  it('deletes old files per period, and goes on when one fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    repository.getRetentions.mockResolvedValue([{ creativeRetentionDays: 7 }]);
    repository.getExpired.mockImplementation(async (days) =>
      days === 7 ? [{ id: 'a' }, { id: 'b' }] : []
    );
    repository.removeFiles
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue([{ id: 'done', path: '/done' }]);
    removeFile.mockResolvedValue(undefined);
    await service.deleteExpiredFiles();

    expect(repository.getExpired.mock.calls.map(([days]) => days)).toEqual([
      7,
      null,
    ]);
    expect(removeFile.mock.calls).toEqual([['/done']]);
    log.mockRestore();
  });

  it('leaves the decisions to the managers', async () => {
    for (const action of [
      () => service.approve(designer, 'creative', { version: 3 }),
      () =>
        service.requestChanges(designer, 'creative', {
          version: 3,
          message: 'x',
        }),
      () => service.scheduled(designer, 'creative', 'post'),
      () => service.updateSettings(designer, 30),
      () => service.createRequests(designer, []),
      () => service.reopen(designer, 'creative'),
      () => service.updateClient(designer, 'client-a', {}),
      () => service.updateCreative(designer, 'creative', { brief: 'x' }),
      () =>
        service.createCreative(designer, {
          title: 'x',
          content: 'x',
          customerId: 'client-a',
          channelIds: [],
          assigneeIds: ['writer'],
        }),
    ]) {
      await expect(action()).rejects.toMatchObject({ status: 403 });
    }
  });

  it('refuses other clients, and channels of another client', async () => {
    const body = { title: 'x', content: 'x', channelIds: [] as string[] };
    for (const customerId of ['client-b', undefined]) {
      await expect(
        service.createCreative(designer, { ...body, customerId })
      ).rejects.toMatchObject({ status: 400 });
    }

    repository.getChannels.mockResolvedValue([
      { id: 'channel-b', customerId: 'client-b' },
    ]);
    await expect(
      service.createCreative(designer, {
        ...body,
        customerId: 'client-a',
        channelIds: ['channel-b'],
      })
    ).rejects.toMatchObject({ status: 400 });
    expect(repository.createCreative).not.toHaveBeenCalled();
  });

  it('shows a designer only the channels of their clients', async () => {
    const ids = async (viewer: typeof manager) =>
      (await service.getCreative(viewer, 'creative')).channels.map((p) => p.id);
    expect(await ids(designer)).toEqual(['channel-a']);
    expect(await ids(manager)).toEqual(['channel-a', 'channel-b']);
  });

  it('stores the path of the media library, not the one of the request', async () => {
    repository.getMedia.mockResolvedValue([
      { id: 'media', path: '/uploads/a.png', status: 'ready' },
    ]);
    await service.addVersion(designer, 'creative', {
      media: [{ id: 'media', path: 'https://evil.example' } as any],
    });
    expect(repository.addVersion.mock.calls[0][3].media).toEqual([
      { id: 'media', path: '/uploads/a.png' },
    ]);
  });

  it('tells the managers about a version and the creator about a decision', async () => {
    await service.addVersion(designer, 'creative', { content: 'x' });
    await vi.waitFor(() =>
      expect(notification.notifyUsers).toHaveBeenCalledTimes(1)
    );
    expect(
      notification.notifyUsers.mock.calls[0][1].map((p: any) => p.id)
    ).toEqual(['manager', 'other-manager']);

    await service.approve(manager, 'creative', { version: 3 });
    await vi.waitFor(() =>
      expect(notification.notifyUsers).toHaveBeenCalledTimes(2)
    );
    expect(
      notification.notifyUsers.mock.calls[1][1].map((p: any) => p.id)
    ).toEqual(['designer']);
  });

  it('saves the change when nobody can be notified', async () => {
    notification.notifyUsers.mockRejectedValue(new Error('down'));
    await expect(
      service.approve(manager, 'creative', { version: 3 })
    ).resolves.toMatchObject({ id: 'creative' });
  });
});

describe('Versions of a creative', () => {
  let creative: {
    version: number;
    status: string;
    clientVersion?: number | null;
  };
  let versions: any[];
  let events: any[];

  const tx = {
    creative: {
      updateMany: async ({ where, data }: any) => {
        if (creative.status === where.status.not) {
          return { count: 0 };
        }
        creative.version += data.version.increment;
        creative.status = data.status;
        creative.clientVersion = data.clientVersion;
        return { count: 1 };
      },
      findUniqueOrThrow: async () => ({ version: creative.version }),
    },
    creativeVersion: {
      findUnique: async ({ where }: any) =>
        versions.find((p) => p.number === where.creativeId_number.number) ||
        null,
      create: async ({ data }: any) => versions.push(data),
      deleteMany: async ({ where }: any) => {
        versions = versions.filter((p) => p.number >= where.number.lt);
      },
    },
    creativeEvent: { create: async ({ data }: any) => events.push(data) },
  };
  const none = {} as any;
  const repository = new CreativesRepository(
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    { model: { $transaction: (run: any) => run(tx) } } as any
  );
  const add = (data: Record<string, any>) =>
    repository.addVersion('org', 'creative', 'me', { note: null, ...data });
  const numbers = () => versions.map((p) => p.number);

  beforeEach(async () => {
    creative = { version: 0, status: 'REQUESTED' };
    versions = [];
    events = [];
    await add({ content: 'v1', media: [{ id: 'media' }] });
    for (let i = 2; i <= 8; i++) {
      await add({ content: `v${i}` });
    }
  });

  it('keeps the current version and the 5 before it', () => {
    expect(numbers()).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it('keeps what a new version leaves out', () => {
    expect(versions.at(-1)).toMatchObject({
      content: 'v8',
      media: [{ id: 'media' }],
    });
  });

  it('restores the oldest version as a new one', async () => {
    creative.status = 'APPROVED';
    creative.clientVersion = 8;
    await add({ restoredFrom: 3 });
    expect(numbers()).toEqual([4, 5, 6, 7, 8, 9]);
    expect(versions.at(-1)).toMatchObject({ content: 'v3', restoredFrom: 3 });
    expect(events.at(-1)).toMatchObject({ type: 'RESTORED', version: 9 });
    // the client doesn't see it until it is sent again
    expect(creative).toMatchObject({
      status: 'IN_REVIEW',
      clientVersion: null,
    });
  });

  it('refuses a version that was removed, and an empty one', async () => {
    await expect(add({ restoredFrom: 2 })).rejects.toMatchObject({
      status: 404,
    });
    await expect(add({ content: ' ', media: [] })).rejects.toMatchObject({
      status: 400,
    });
  });

  it('changes nothing once it is scheduled', async () => {
    creative.status = 'SCHEDULED';
    expect(await add({ content: 'x' })).toBe(false);
    expect(numbers()).toEqual([3, 4, 5, 6, 7, 8]);
  });
});
