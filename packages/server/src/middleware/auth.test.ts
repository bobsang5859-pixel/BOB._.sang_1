import jwt from 'jsonwebtoken';
import { Response, NextFunction } from 'express';
import { authenticate, requirePermission, AuthRequest } from './auth';

// Mock env module to provide known test secrets
jest.mock('../utils/env', () => ({
  JWT_ACCESS_SECRET: 'test-secret',
  JWT_REFRESH_SECRET: 'test-refresh-secret',
}));

// Mock prisma
const mockFindUnique = jest.fn();
jest.mock('../index', () => ({
  prisma: {
    user: {
      findUnique: (...args: any[]) => mockFindUnique(...args),
    },
  },
}));

// Helpers to build mock Express objects
function mockReq(overrides: Partial<AuthRequest> = {}): AuthRequest {
  return {
    headers: {},
    ...overrides,
  } as AuthRequest;
}

function mockRes(): Response {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res as Response;
}

function mockNext(): NextFunction {
  return jest.fn();
}

// Helper to create a valid JWT signed with the test secret
function createToken(
  payload: { userId: string; username: string },
  options?: jwt.SignOptions,
): string {
  return jwt.sign(payload, 'test-secret', options);
}

// Standard mock user returned from prisma
function makeMockUser(overrides: Record<string, any> = {}) {
  return {
    id: 'user-1',
    username: 'testuser',
    display_name: 'Test User',
    department_id: 'dept-1',
    is_active: true,
    last_logout_at: null,
    direct_permissions: [] as string[],
    roles: [
      {
        role: {
          permissions: [
            { permission: { key: 'INVENTORY_VIEW' } },
            { permission: { key: 'INVENTORY_EDIT' } },
          ],
        },
      },
    ],
    ...overrides,
  };
}

describe('authenticate', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should set req.user with correct permissions for a valid token', async () => {
    const user = makeMockUser();
    mockFindUnique.mockResolvedValue(user);

    const token = createToken({ userId: 'user-1', username: 'testuser' });
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);

    // Wait for the async prisma call to resolve
    await new Promise(process.nextTick);

    expect(mockFindUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
      }),
    );
    expect(req.user).toEqual({
      id: 'user-1',
      username: 'testuser',
      display_name: 'Test User',
      department_id: 'dept-1',
      permissions: ['INVENTORY_VIEW', 'INVENTORY_EDIT'],
    });
    expect(next).toHaveBeenCalled();
  });

  it('should return 401 when Authorization header is missing', () => {
    const req = mockReq();
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: '인증이 필요합니다.' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for an invalid token', () => {
    const req = mockReq({
      headers: { authorization: 'Bearer invalid.token.here' },
    } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: '유효하지 않은 토큰입니다.' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 for an expired token', () => {
    // Create a token that expired 1 hour ago
    const token = createToken({ userId: 'user-1', username: 'testuser' }, { expiresIn: '-1h' });
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: '유효하지 않은 토큰입니다.' });
  });

  it('should return 401 for inactive user', async () => {
    const user = makeMockUser({ is_active: false });
    mockFindUnique.mockResolvedValue(user);

    const token = createToken({ userId: 'user-1', username: 'testuser' });
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: '비활성 사용자입니다.' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should return 401 when token was issued before last_logout_at', async () => {
    // Token issued "now", but last_logout_at is in the future relative to iat
    const futureLogout = new Date(Date.now() + 60_000);
    const user = makeMockUser({ last_logout_at: futureLogout });
    mockFindUnique.mockResolvedValue(user);

    const token = createToken({ userId: 'user-1', username: 'testuser' });
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);
    await new Promise(process.nextTick);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ error: '로그아웃된 토큰입니다.' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should merge direct_permissions with role permissions', async () => {
    const user = makeMockUser({
      direct_permissions: ['ALERT_VIEW', 'REPORT_EXPORT'],
    });
    mockFindUnique.mockResolvedValue(user);

    const token = createToken({ userId: 'user-1', username: 'testuser' });
    const req = mockReq({ headers: { authorization: `Bearer ${token}` } } as any);
    const res = mockRes();
    const next = mockNext();

    authenticate(req, res, next);
    await new Promise(process.nextTick);

    expect(req.user!.permissions).toEqual(
      expect.arrayContaining(['INVENTORY_VIEW', 'INVENTORY_EDIT', 'ALERT_VIEW', 'REPORT_EXPORT']),
    );
    expect(req.user!.permissions).toHaveLength(4);
    expect(next).toHaveBeenCalled();
  });
});

describe('requirePermission', () => {
  it('should call next() when user has the required permission', () => {
    const req = mockReq({
      user: {
        id: 'user-1',
        username: 'testuser',
        display_name: 'Test User',
        department_id: 'dept-1',
        permissions: ['INVENTORY_VIEW', 'INVENTORY_EDIT'],
      },
    });
    const res = mockRes();
    const next = mockNext();

    const middleware = requirePermission('INVENTORY_VIEW');
    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('should return 403 when user lacks the required permission', () => {
    const req = mockReq({
      user: {
        id: 'user-1',
        username: 'testuser',
        display_name: 'Test User',
        department_id: 'dept-1',
        permissions: ['ALERT_VIEW'],
      },
    });
    const res = mockRes();
    const next = mockNext();

    const middleware = requirePermission('INVENTORY_VIEW');
    middleware(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: '권한이 없습니다.' });
    expect(next).not.toHaveBeenCalled();
  });

  it('should allow SYSTEM_ADMIN to bypass any permission check', () => {
    const req = mockReq({
      user: {
        id: 'user-1',
        username: 'admin',
        display_name: 'Admin',
        department_id: 'dept-1',
        permissions: ['SYSTEM_ADMIN'],
      },
    });
    const res = mockRes();
    const next = mockNext();

    const middleware = requirePermission('INVENTORY_VIEW', 'INVENTORY_EDIT', 'REPORT_EXPORT');
    middleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });
});
