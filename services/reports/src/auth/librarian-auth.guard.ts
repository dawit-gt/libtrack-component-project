import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import axios from 'axios';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: 'MEMBER' | 'LIBRARIAN';
}

@Injectable()
export class LibrarianAuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers?.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing or malformed Authorization header');
    }

    const authServiceUrl =
      process.env.AUTH_SERVICE_URL || 'http://localhost:3001';

    let data: { valid?: boolean; user?: AuthenticatedUser };
    try {
      const response = await axios.get(`${authServiceUrl}/auth/verify`, {
        headers: { Authorization: authHeader },
        timeout: 5000,
      });
      data = response.data;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    if (!data?.valid || !data?.user) {
      throw new UnauthorizedException('Invalid verification response');
    }

    if (data.user.role !== 'LIBRARIAN') {
      throw new ForbiddenException('Access denied. LIBRARIAN role required.');
    }

    request.user = data.user;
    return true;
  }
}
