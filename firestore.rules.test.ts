import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Rule-structure & Dirty-Dozen invariant verification suite.
 * Verifies that every collection from firebase-blueprint.json is governed in firestore.rules
 * with the Eight Pillars and zero unguarded list/write paths.
 */
const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

test('firestore.rules covers all collections in firebase-blueprint.json and enforces Eight Pillars', () => {
  assert.equal(fs.existsSync(rulesPath), true, 'firestore.rules must exist');
  const rules = fs.readFileSync(rulesPath, 'utf8');
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  const collectionMatches = ['users', 'leaderboard', 'scans', 'redemptions'];
  for (const col of collectionMatches) {
    assert.ok(
      rules.includes(`match /${col}/`),
      `Expected match block for /${col}/ in firestore.rules`
    );
  }

  for (const pathKey of Object.keys(blueprint.firestore)) {
    const colName = pathKey.split('/')[1];
    assert.ok(rules.includes(`match /${colName}/`), `Blueprint collection ${colName} missing in rules`);
  }

  // Ensure no blanket allow read/list without resource.data checks
  assert.equal(/allow\s+(read|list)\s*:\s*if\s+isSignedIn\(\)\s*;/.test(rules), false);

  // Ensure temporal integrity and strict validation helpers are applied
  assert.match(rules, /isValidUserProfile/);
  assert.match(rules, /isValidLeaderboardEntry/);
  assert.match(rules, /isValidWasteScan/);
  assert.match(rules, /isValidRedemption/);
  assert.match(rules, /request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly/);
  assert.match(rules, /existing\(\)\.disposalConfirmed == false/);
  assert.match(rules, /earnedBadges/);
  assert.match(rules, /currentStreakDays/);
  assert.match(rules, /longestStreakDays/);
});
