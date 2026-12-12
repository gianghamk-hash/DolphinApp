'use strict';

// Apply once after deploying the new archive writers. Default mode only reads.
const { parseArgs } = require('node:util');
const { createRequire } = require('node:module');
const requireFunctions = createRequire(require.resolve('../functions/package.json'));
const { initializeApp, applicationDefault } = requireFunctions('firebase-admin/app');
const { FieldPath, Timestamp, getFirestore } = requireFunctions('firebase-admin/firestore');
const { dateAt, expiresAt } = require('../order-history.js');

const collections = ['bun_history', 'lounge_history_sessions', 'res_history', 'show_history'];
const { values } = parseArgs({
  options: { project: { type: 'string' }, apply: { type: 'boolean' } }
});
if (!values.project) throw new Error('Provide --project PROJECT_ID. Add --apply to write TTL fields.');

const app = initializeApp({ projectId: values.project, credential: applicationDefault() });
const db = getFirestore(app);

async function migrate(name) {
  const archive = db.collection(name);
  const query = archive.select('date', 'timestamp', 'expireAt').orderBy(FieldPath.documentId()).limit(200);
  let cursor, scanned = 0, needsUpdate = 0, skipped = 0;
  while (true) {
    const page = await (cursor ? query.startAfter(cursor) : query).get();
    if (page.empty) break;
    const batch = db.batch();
    let updates = 0;
    for (const doc of page.docs) {
      scanned++;
      const data = doc.data();
      let expiry = expiresAt(data.date, name);
      const archived = data.timestamp?.toMillis?.() ?? data.timestamp;
      if (!Number.isFinite(expiry) && Number.isFinite(archived) && archived > 0 && Number.isFinite(new Date(archived).valueOf())) {
        expiry = expiresAt(dateAt(archived), name);
      }
      if (!Number.isFinite(expiry)) {
        skipped++;
        continue;
      }
      if (data.expireAt?.toMillis?.() === expiry) continue;
      needsUpdate++;
      updates++;
      if (values.apply) batch.update(doc.ref, { expireAt: Timestamp.fromMillis(expiry) }, { lastUpdateTime: doc.updateTime });
    }
    if (values.apply && updates) await batch.commit();
    cursor = page.docs.at(-1);
  }
  console.log(name, { scanned, needsUpdate, skipped });
  return skipped;
}

(async () => {
  console.log(values.apply ? 'Writing TTL fields for' : 'Previewing TTL fields for', values.project);
  let skipped = 0;
  for (const name of collections) skipped += await migrate(name);
  if (skipped) process.exitCode = 2;
})().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
