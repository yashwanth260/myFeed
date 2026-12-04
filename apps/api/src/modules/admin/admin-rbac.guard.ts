import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class AdminWriteGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      return true;
    }
    const user = req.user;
    if (
      user?.adminType === 'VIEW_ADMIN' ||
      user?.teamRole === 'MANAGING_TEAM' ||
      user?.teamRole === 'DOCUMENT_TEAM'
    ) {
      throw new ForbiddenException(
        'View Admin (Managing / Document Team) has strictly read-only access and cannot modify records.',
      );
    }
    return true;
  }
}

@Injectable()
export class MasterAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user;
    if (
      user?.adminType === 'VIEW_ADMIN' ||
      user?.teamRole === 'MANAGING_TEAM' ||
      user?.teamRole === 'DOCUMENT_TEAM'
    ) {
      throw new ForbiddenException('Restricted to Master Developer Admin (Edit Admin) only.');
    }
    return true;
  }
}
