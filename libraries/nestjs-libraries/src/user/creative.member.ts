import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Role, TeamRole } from '@prisma/client';

export interface TeamAccess {
  teamRoles: TeamRole[];
  customerIds: string[];
}

// Who looks at the creatives: a social media manager (creativeOnly false), or
// a graphic designer / content creator of some clients (empty = every client)
export interface CreativeViewer {
  orgId: string;
  userId: string;
  creativeOnly: boolean;
  customerIds: string[];
  // the super admin who views the app as them
  viewedBy?: string;
}

export const isCreativeOnly = (
  member?: { role?: Role; teamRoles?: TeamRole[] } | null
) => member?.role === Role.USER && !!member.teamRoles?.length;

export const canAccessCustomer = (
  viewer: { creativeOnly: boolean; customerIds: string[] },
  customerId: string | null
) =>
  !viewer.creativeOnly ||
  !viewer.customerIds.length ||
  (!!customerId && viewer.customerIds.includes(customerId));

// an instance admin (also while impersonating) is never restricted
export const creativeViewer = (request: any): CreativeViewer => {
  const member = request.org?.users?.[0];
  return {
    orgId: request.org?.id,
    userId: request.user?.id,
    creativeOnly: !request.user?.isSuperAdmin && isCreativeOnly(member),
    customerIds: member?.customerIds || [],
    ...(request.viewedBy ? { viewedBy: request.viewedBy.id } : {}),
  };
};

export const GetCreativeViewer = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) =>
    creativeViewer(ctx.switchToHttp().getRequest())
);
