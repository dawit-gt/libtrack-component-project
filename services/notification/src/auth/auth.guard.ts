import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'MEMBER' | 'LIBRARIAN';
}

@Injectable()
export class AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or malformed Authorization header');
    }

    const authServiceUrl =
      process.env.AUTH_SERVICE_URL || 'http://localhost:3001';

    try {
      const response = await fetch(`${authServiceUrl}/auth/verify`, {
        method: 'GET',
        headers: {
          Authorization: authHeader,
        },
        signal: AbortSignal.timeout(5000),
      });

      if (!response.ok) {
        throw new UnauthorizedException('Invalid or expired token');
      }

      const data = (await response.json()) as {
        valid?: boolean;
        user?: AuthenticatedUser;
      };

      if (!data?.valid || !data?.user) {
        throw new UnauthorizedException('Invalid verification response');
      }

      request.user = {
        id: data.user.id,
        name: data.user.name,
        email: data.user.email,
        role: data.user.role,
      };

      return true;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Authentication verification failed');
    }
  }
}
