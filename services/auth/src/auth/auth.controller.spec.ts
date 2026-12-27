import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';

describe('AuthController', () => {
  let controller: AuthController;
  let authService: {
    login: jest.Mock;
    verifyToken: jest.Mock;
  };

  beforeEach(async () => {
    authService = {
      login: jest.fn(),
      verifyToken: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: authService }],
    }).compile();

    controller = module.get<AuthController>(AuthController);
  });

  it('delegates POST /auth/login to AuthService.login', async () => {
    const expected = {
      accessToken: 'jwt-token',
      user: {
        id: 'usr_1',
        name: 'Abebe Kebede',
        email: 'librarian@libtrack.edu',
        role: Role.LIBRARIAN,
      },
    };
    authService.login.mockResolvedValue(expected);

    const result = await controller.login({
      email: 'librarian@libtrack.edu',
      password: 'Pass123!',
    });

    expect(result).toEqual(expected);
  });

  it('delegates GET /auth/verify to AuthService.verifyToken', async () => {
    const expected = {
      valid: true as const,
      user: {
        id: 'usr_1',
        name: 'Abebe Kebede',
        email: 'librarian@libtrack.edu',
        role: Role.LIBRARIAN,
      },
    };
    authService.verifyToken.mockResolvedValue(expected);

    const result = await controller.verify('Bearer jwt-token');

    expect(authService.verifyToken).toHaveBeenCalledWith('Bearer jwt-token');
    expect(result).toEqual(expected);
  });
});
