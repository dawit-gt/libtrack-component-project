import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';

export interface AuthUserResponse {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface JwtPayload {
  sub: string;
  name: string;
  email: string;
  role: Role;
}

const SEED_ACCOUNTS: Array<{
  name: string;
  email: string;
  password: string;
  role: Role;
}> = [
  {
    name: 'Abebe Kebede',
    email: 'librarian@libtrack.edu',
    password: 'Pass123!',
    role: Role.LIBRARIAN,
  },
  {
    name: 'Sara Tadesse',
    email: 'student1@libtrack.edu',
    password: 'Pass123!',
    role: Role.MEMBER,
  },
  {
    name: 'Dawit Bekele',
    email: 'student2@libtrack.edu',
    password: 'Pass123!',
    role: Role.MEMBER,
  },
];

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit() {
    await this.seedDefaultUsers();
  }

  async seedDefaultUsers(): Promise<void> {
    for (const account of SEED_ACCOUNTS) {
      const existing = await this.prisma.user.findUnique({
        where: { email: account.email },
      });

      if (!existing) {
        const passwordHash = await bcrypt.hash(account.password, 10);
        await this.prisma.user.create({
          data: {
            name: account.name,
            email: account.email,
            passwordHash,
            role: account.role,
          },
        });
        this.logger.log(`Seeded default account: ${account.email} (${account.role})`);
      }
    }
  }

  async login(dto: LoginDto): Promise<{ accessToken: string; user: AuthUserResponse }> {
    const identifier = (dto.email || dto.username || '').trim().toLowerCase();
    if (!identifier) {
      throw new BadRequestException('Email or username is required');
    }

    const user = await this.prisma.user.findUnique({
      where: { email: identifier },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async verifyToken(
    authorizationHeader?: string,
  ): Promise<{ valid: true; user: AuthUserResponse }> {
    if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or malformed Authorization header');
    }

    const token = authorizationHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException('Bearer token is empty');
    }

    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
      if (!payload?.sub || !payload?.email || !payload?.role) {
        throw new UnauthorizedException('Invalid token payload');
      }

      return {
        valid: true,
        user: {
          id: payload.sub,
          name: payload.name,
          email: payload.email,
          role: payload.role,
        },
      };
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
