/**
 * SQLite → PostgreSQL 데이터 이전 스크립트
 *
 * 사용법:
 *   npx ts-node scripts/migrate-from-v1.ts --sqlite-path /path/to/v1.db
 *
 * 전제조건:
 *   - PostgreSQL에 prisma migrate deploy가 완료된 상태
 *   - better-sqlite3 패키지 설치: npm install better-sqlite3
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const sqlitePath = process.argv.find((a) => a.startsWith('--sqlite-path='))?.split('=')[1]
    || process.argv[process.argv.indexOf('--sqlite-path') + 1];

  if (!sqlitePath) {
    console.error('Usage: npx ts-node scripts/migrate-from-v1.ts --sqlite-path /path/to/v1.db');
    process.exit(1);
  }

  console.log(`SQLite path: ${sqlitePath}`);
  console.log('이 스크립트는 v1 SQLite 데이터를 PostgreSQL로 마이그레이션합니다.');
  console.log('');

  try {
    // Dynamic import for better-sqlite3
    const Database = require('better-sqlite3');
    const db = new Database(sqlitePath, { readonly: true });

    // Migration order matters due to foreign key constraints
    const tables = [
      'Department',
      'User',
      'Role',
      'Permission',
      'RolePermission',
      'UserRole',
      'Vendor',
      'Item',
      'ItemVendorMap',
      'PriceHistory',
      'Patient',
      'DiseaseCode',
      'WardRoom',
      'UsageBaseline',
      'WardRequest',
      'WardRequestItem',
      'ApprovalAction',
      'ApprovalActionItem',
      'PurchaseOrder',
      'PurchaseOrderItem',
      'GoodsReceipt',
      'StockInItem',
      'InventoryLot',
      'Inventory',
      'StockOut',
      'StockOutItem',
      'StockOutLotAllocation',
      'EquipmentUnit',
      'EquipmentRepair',
      'Usage',
      'Loan',
      'AuditLog',
      'AppSetting',
    ];

    for (const table of tables) {
      try {
        const rows = db.prepare(`SELECT * FROM "${table}"`).all();
        if (rows.length === 0) {
          console.log(`  ${table}: 0 rows (skip)`);
          continue;
        }

        // Use raw insert for each row
        let inserted = 0;
        for (const row of rows) {
          try {
            const columns = Object.keys(row);
            const values = Object.values(row);
            const placeholders = columns.map((_, i) => `$${i + 1}`).join(', ');
            const columnNames = columns.map((c) => `"${c}"`).join(', ');

            await prisma.$executeRawUnsafe(
              `INSERT INTO "${table}" (${columnNames}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
              ...values,
            );
            inserted++;
          } catch (e: any) {
            // Skip individual row errors (constraint violations, etc.)
          }
        }

        console.log(`  ${table}: ${inserted}/${rows.length} rows migrated`);
      } catch (e: any) {
        console.log(`  ${table}: SKIP (${e.message})`);
      }
    }

    db.close();
    console.log('\nMigration complete!');
    console.log('Note: UUID 형식이 다를 수 있으므로 데이터 검증을 권장합니다.');

  } catch (e: any) {
    console.error('Migration failed:', e.message);
    console.error('better-sqlite3가 설치되어 있는지 확인하세요: npm install better-sqlite3');
    process.exit(1);
  }
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
