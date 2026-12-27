import { Test, TestingModule } from '@nestjs/testing';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('AuthService', () => {
  let service: AuthService;
  let jwtService: JwtService;
  let mockPrisma: {
    user: {
      findUnique: jest.Mock;
      create: jest.Mock;
    };
  };

  const sampleUser = {
    id: 'usr_123',
    name: 'Sara Tadesse',
    email: 'student1@libtrack.edu',
    passwordHash: '',
    role: Role.MEMBER,
  };

  beforeAll(async () => {
    sampleUser.passwordHash = await bcrypt.hash('Pass123!', 10);
  });

  beforeEach(async () => {
    mockPrisma = {
      user: {
        findUnique: jest.fn(),
        create: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      imports: [
        JwtModule.register({
          secret: 'test-secret-key',
          signOptions: { expiresIn: '1h' },
        }),
      ],
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jwtService = module.get<JwtService>(JwtService);
  });

  describe('seedDefaultUsers', () => {
    it('seeds the 3 synthetic accounts when they do not exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);
      mockPrisma.user.create.mockResolvedValue({});

      await service.seedDefaultUsers();

      expect(mockPrisma.user.findUnique).toHaveBeenCalledTimes(3);
      expect(mockPrisma.user.create).toHaveBeenCalledTimes(3);
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'librarian@libtrack.edu',
            name: 'Abebe Kebede',
            role: Role.LIBRARIAN,
          }),
        }),
      );
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'student1@libtrack.edu',
            name: 'Sara Tadesse',
            role: Role.MEMBER,
          }),
        }),
      );
      expect(mockPrisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'student2@libtrack.edu',
            name: 'Dawit Bekele',
            role: Role.MEMBER,
          }),
        }),
      );
    });

    it('skips creating accounts that already exist', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(sampleUser);

      await service.seedDefaultUsers();

      expect(mockPrisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('returns accessToken and user object for valid email and password', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(sampleUser);

      const result = await service.login({
        email: 'student1@libtrack.edu',
        password: 'Pass123!',
      });

      expect(result.accessToken).toBeDefined();
      expect(result.user).toEqual({
        id: 'usr_123',
        name: 'Sara Tadesse',
        email: 'student1@libtrack.edu',
        role: Role.MEMBER,
      });

      const decoded = await jwtService.verifyAsync(result.accessToken);
      expect(decoded.sub).toBe('usr_123');
      expect(decoded.role).toBe(Role.MEMBER);
    });

    it('accepts username field matching email case-insensitively', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(sampleUser);

      const result = await service.login({
        username: 'STUDENT1@LIBTRACK.EDU',
        password: 'Pass123!',
      });

      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'student1@libtrack.edu' },
      });
      expect(result.user.email).toBe('student1@libtrack.edu');
    });

    it('throws BadRequestException when neither email nor username is provided', async () => {
      await expect(service.login({ password: 'Pass123!' })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('throws UnauthorizedException when user is not found', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'nobody@libtrack.edu', password: 'Pass123!' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('throws UnauthorizedException when password does not match', async () => {
      mockPrisma.user.findUnique.mockResolvedValue(sampleUser);

      await expect(
        service.login({ email: 'student1@libtrack.edu', password: 'WrongPassword' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('verifyToken', () => {
    it('returns valid: true and user details for a valid Bearer token', async () => {
      const token = await jwtService.signAsync({
        sub: 'usr_123',
        name: 'Sara Tadesse',
        email: 'student1@libtrack.edu',
        role: Role.MEMBER,
      });

      const result = await service.verifyToken(`Bearer ${token}`);

      expect(result).toEqual({
        valid: true,
        user: {
          id: 'usr_123',
          name: 'Sara Tadesse',
          email: 'student1@libtrack.edu',
          role: Role.MEMBER,
        },
      });
    });

    it('throws UnauthorizedException when Authorization header is missing', async () => {
      await expect(service.verifyToken(undefined)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when Authorization header is not Bearer scheme', async () => {
      await expect(service.verifyToken('Basic abc123')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('throws UnauthorizedException when token is invalid', async () => {
      await expect(service.verifyToken('Bearer invalid.jwt.token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });
});
