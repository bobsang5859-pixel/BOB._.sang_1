/**
 * 환경변수 검증 유틸리티
 *
 * 프로덕션에서 JWT_ACCESS_SECRET, JWT_REFRESH_SECRET 미설정 시 서버 시작 거부.
 * 개발환경에서는 디폴트 허용하되 경고 출력.
 */

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getRequiredEnv(key: string, devDefault?: string): string {
  const value = process.env[key];
  if (value) return value;

  if (IS_PRODUCTION) {
    throw new Error(
      `FATAL: 환경변수 ${key}가 설정되지 않았습니다. ` +
      `프로덕션에서는 반드시 .env 파일에 설정하세요.`,
    );
  }

  if (devDefault) {
    console.warn(`⚠️  ${key} 미설정 — 개발용 디폴트 사용. 프로덕션에서는 반드시 변경하세요.`);
    return devDefault;
  }

  throw new Error(`환경변수 ${key}가 설정되지 않았습니다.`);
}

export const JWT_ACCESS_SECRET = getRequiredEnv(
  'JWT_ACCESS_SECRET',
  'dev-access-secret-DO-NOT-USE-IN-PRODUCTION',
);

export const JWT_REFRESH_SECRET = getRequiredEnv(
  'JWT_REFRESH_SECRET',
  'dev-refresh-secret-DO-NOT-USE-IN-PRODUCTION',
);
