import { describe, expect, it, vi } from 'vitest';
import { UsersService } from '@gitroom/nestjs-libraries/database/prisma/users/users.service';

const setup = (user: any, withPassword: any = null) => {
  const repository = {
    getUserById: vi.fn(async () => user),
    getUserByEmail: vi.fn(async () => withPassword),
    updatePassword: vi.fn(async () => ({ id: 'u' })),
    setFirstPassword: vi.fn(async () => ({ id: 'u' })),
  };
  const service = Object.create(UsersService.prototype) as UsersService;
  Object.assign(service, { _usersRepository: repository });
  return { service, repository };
};

describe('resetting a password', () => {
  it('changes the password of an account that has one', async () => {
    const { service, repository } = setup({ id: 'u', providerName: 'LOCAL' });
    expect(await service.resetPassword('u', 'new')).toBeTruthy();
    expect(repository.updatePassword).toHaveBeenCalledWith('u', 'new');
    expect(repository.setFirstPassword).not.toHaveBeenCalled();
  });

  it('gives an account of another service its first password', async () => {
    const { service, repository } = setup({ id: 'u', providerName: 'GOOGLE' });
    expect(await service.resetPassword('u', 'new')).toBeTruthy();
    expect(repository.setFirstPassword).toHaveBeenCalledWith('u', 'new');
  });

  it('never makes a second account with a password for one address', async () => {
    const { service, repository } = setup(
      { id: 'u', email: 'a@example.com', providerName: 'GOOGLE' },
      { id: 'other' }
    );
    expect(await service.resetPassword('u', 'new')).toBe(false);
    expect(repository.setFirstPassword).not.toHaveBeenCalled();
  });

  it('refuses an account that is gone', async () => {
    const { service } = setup(null);
    expect(await service.resetPassword('u', 'new')).toBe(false);
  });
});
