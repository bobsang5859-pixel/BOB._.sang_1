import path from 'path';

/**
 * 파일명에서 Path Traversal 공격 문자 제거
 *
 * - 경로 구분자 (/, \) 제거
 * - .. 제거
 * - null bytes 제거
 * - 파일명만 추출 (path.basename)
 * - 빈 문자열이면 타임스탬프로 대체
 */
export function sanitizeFilename(original: string): string {
  // 1. null bytes 제거
  let name = original.replace(/\0/g, '');

  // 2. path.basename으로 경로 부분 제거
  name = path.basename(name);

  // 3. .. 패턴 제거
  name = name.replace(/\.\./g, '');

  // 4. 경로 구분자 제거
  name = name.replace(/[/\\]/g, '');

  // 5. 특수문자 제한 (영문, 한글, 숫자, -, _, . 만 허용)
  name = name.replace(/[^a-zA-Z0-9가-힣\-_.\s]/g, '');

  // 6. 빈 문자열 방지
  if (!name || name === '') {
    name = 'unnamed';
  }

  return name;
}

/**
 * 업로드된 파일의 최종 경로가 허용된 디렉토리 내에 있는지 검증
 */
export function isPathWithin(filePath: string, allowedDir: string): boolean {
  const resolved = path.resolve(filePath);
  const resolvedDir = path.resolve(allowedDir);
  return resolved.startsWith(resolvedDir + path.sep) || resolved === resolvedDir;
}
