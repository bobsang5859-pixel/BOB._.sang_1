import { prisma } from '../index';
import { Prisma } from '@prisma/client';

type DocType = 'REQ' | 'PO' | 'GR' | 'SO';

const prefixMap: Record<DocType, { prefix: string; table: string; field: string }> = {
  REQ: { prefix: 'REQ', table: 'WardRequest', field: 'request_no' },
  PO:  { prefix: 'PO',  table: 'PurchaseOrder', field: 'po_no' },
  GR:  { prefix: 'GR',  table: 'GoodsReceipt', field: 'gr_no' },
  SO:  { prefix: 'SO',  table: 'StockOut', field: 'so_no' },
};

/**
 * 문서번호 자동채번 — MAX+1 + pg_advisory_xact_lock
 *
 * v1 문제: COUNT(*) 기반 → 삭제 시 번호 충돌
 * v1.5 수정: MAX+1 + Advisory Lock으로 동시성 안전하게 처리
 *
 * Advisory Lock ID 계산: DocType 문자 코드 × 1_000_000 + YYYYMMDD
 * → 같은 날짜/같은 문서 유형끼리만 잠금 경합
 */
export async function generateDocNo(type: DocType): Promise<string> {
  const config = prefixMap[type];
  const today = new Date();
  const dateStr =
    today.getFullYear().toString() +
    String(today.getMonth() + 1).padStart(2, '0') +
    String(today.getDate()).padStart(2, '0');
  const prefix = `${config.prefix}-${dateStr}-`;

  // Advisory lock ID: 고유하게 DocType + 날짜 조합
  const lockId = type.charCodeAt(0) * 1_000_000 + parseInt(dateStr);

  return await prisma.$transaction(async (tx) => {
    // 1. Advisory lock 획득 (트랜잭션 끝나면 자동 해제)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${lockId})`;

    // 2. 오늘 날짜의 가장 큰 번호 조회 (파라미터 바인딩으로 SQL Injection 방지)
    const likePattern = `${prefix}%`;

    // Prisma의 $queryRaw는 tagged template으로만 파라미터 바인딩 지원
    // 테이블명/컬럼명은 동적이므로 allowlist 기반으로 안전하게 처리
    let result: { doc_no: string }[];

    switch (type) {
      case 'REQ':
        result = await tx.$queryRaw<{ doc_no: string }[]>`
          SELECT request_no AS doc_no FROM "WardRequest"
          WHERE request_no LIKE ${likePattern}
          ORDER BY request_no DESC LIMIT 1`;
        break;
      case 'PO':
        result = await tx.$queryRaw<{ doc_no: string }[]>`
          SELECT po_no AS doc_no FROM "PurchaseOrder"
          WHERE po_no LIKE ${likePattern}
          ORDER BY po_no DESC LIMIT 1`;
        break;
      case 'GR':
        result = await tx.$queryRaw<{ doc_no: string }[]>`
          SELECT gr_no AS doc_no FROM "GoodsReceipt"
          WHERE gr_no LIKE ${likePattern}
          ORDER BY gr_no DESC LIMIT 1`;
        break;
      case 'SO':
        result = await tx.$queryRaw<{ doc_no: string }[]>`
          SELECT so_no AS doc_no FROM "StockOut"
          WHERE so_no LIKE ${likePattern}
          ORDER BY so_no DESC LIMIT 1`;
        break;
    }

    // 3. 다음 번호 계산
    let seq = 1;
    if (result.length > 0) {
      const lastNo = result[0].doc_no;
      const lastSeq = parseInt(lastNo.substring(prefix.length));
      if (!isNaN(lastSeq)) seq = lastSeq + 1;
    }

    return `${prefix}${String(seq).padStart(4, '0')}`;
  });
}
