import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Inject, Injectable, Module, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';

export const ADMIN_TOKEN = Symbol('ADMIN_TOKEN');

const sameSecret = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

/**
 * Protects the admin API (conversations, appointments, metrics): `Authorization: Bearer <ADMIN_TOKEN>`.
 * Fails closed: with no ADMIN_TOKEN configured, every admin request is rejected.
 */
@Injectable()
export class AdminTokenGuard implements CanActivate {
  constructor(@Inject(ADMIN_TOKEN) private readonly token: string | undefined) {}

  canActivate(context: ExecutionContext): boolean {
    const header = context.switchToHttp().getRequest<Request>().header('authorization') ?? '';
    const presented = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
    if (!this.token || !presented || !sameSecret(presented, this.token)) {
      throw new UnauthorizedException('Missing or invalid admin token');
    }
    return true;
  }
}

@Module({
  providers: [{ provide: ADMIN_TOKEN, useFactory: () => process.env.ADMIN_TOKEN || undefined }, AdminTokenGuard],
  exports: [ADMIN_TOKEN, AdminTokenGuard],
})
export class AdminAuthModule {}
