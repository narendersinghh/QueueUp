import { PrismaRepository } from '@gitroom/nestjs-libraries/database/prisma/prisma.service';
import { Injectable } from '@nestjs/common';

interface CanvaTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

// The tokens are encrypted by the service, only getTokens reads them
@Injectable()
export class CanvaRepository {
  constructor(private _canvaConnection: PrismaRepository<'canvaConnection'>) {}

  getConnection(userId: string) {
    return this._canvaConnection.model.canvaConnection.findUnique({
      where: { userId },
      select: { name: true },
    });
  }

  getTokens(userId: string) {
    return this._canvaConnection.model.canvaConnection.findUnique({
      where: { userId },
      select: { accessToken: true, refreshToken: true, expiresAt: true },
    });
  }

  saveConnection(userId: string, data: CanvaTokens & { name: string | null }) {
    return this._canvaConnection.model.canvaConnection.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
      select: { name: true },
    });
  }

  // only while it still has the refresh token that was used, not when it was
  // disconnected or connected again in the meantime
  async replaceTokens(userId: string, used: string, data: CanvaTokens) {
    const { count } =
      await this._canvaConnection.model.canvaConnection.updateMany({
        where: { userId, refreshToken: used },
        data,
      });
    return count > 0;
  }

  async deleteConnection(userId: string, refreshToken?: string) {
    await this._canvaConnection.model.canvaConnection.deleteMany({
      where: { userId, ...(refreshToken ? { refreshToken } : {}) },
    });
  }

  // another Canva app: the tokens of the one before are of no use
  async deleteAllConnections() {
    await this._canvaConnection.model.canvaConnection.deleteMany({});
  }
}
