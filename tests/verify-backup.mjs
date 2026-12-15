import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';

const snapshot = createClient({ url: 'file:' + process.argv[2] });
try {
  assert.equal((await snapshot.execute('PRAGMA integrity_check')).rows[0][0], 'ok');
  assert.equal((await snapshot.execute('SELECT COUNT(*) FROM retention_policies')).rows[0][0], 4);
} finally {
  snapshot.close();
}
