"""Offline regression for the operator-only, read-only monitor usage report."""
import datetime as dt
import json
import runpy
import sqlite3
import unittest
from pathlib import Path

report = runpy.run_path(str(Path(__file__).resolve().parents[1] /
    'scripts/monitor-workflows/report-usage.py'))['report']


class MonitorUsage(unittest.TestCase):
    def test_cohorts_and_private_data(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.executescript("""
          CREATE TABLE credit_events(event_id,api_key_hash,delta_credits,source,amount_usd,created_at);
          CREATE TABLE api_accounts(api_key_hash PRIMARY KEY,label);
          CREATE TABLE monitor_jobs(product,state,budget_paused,latest_version,expires_at,created_at);
        """)
        now = dt.datetime(2026, 7, 1, 12, tzinfo=dt.timezone.utc)
        slug = 'saas-churn-trigger-digest'
        for key, label in [('a-sensitive', 'real'), ('b-sensitive', 'internal-smoke'),
                           ('c-sensitive', 'new'), ('d-sensitive', 'local')]:
            db.execute('INSERT INTO api_accounts VALUES (?,?)', (key, label))

        def event(key, ago, source, debit=-8, amount=0):
            db.execute('INSERT INTO credit_events VALUES (?,?,?,?,?,?)',
                       ('private', key + '-sensitive', debit, source, amount,
                        (now-dt.timedelta(days=ago)).isoformat()))
        for wallet in 'abc':
            event(wallet, 33, 'stripe_new:purchase', 85, 1)
        event('d', 1, 'stripe:late', 85, 1)
        for key, age in [('a',31), ('a',31), ('a',24), ('b',32), ('c',7), ('c',6), ('d',4)]:
            event(key, age, 'monitor_preview:' + slug)
        event('a', 1, 'monitor_report:' + slug)
        event('a', 1, 'monitor_report:' + slug, 0)
        event('a', 1, 'unrelated-sync')
        event('a', -1, 'monitor_preview:' + slug)
        ms = int(now.timestamp()*1000)
        for paused, expires in [(0, ms-1), (0, ms+1), (1, ms+1)]:
            db.execute("INSERT INTO monitor_jobs VALUES (?, 'active', ?, 2, ?, ?)",
                       (slug, paused, expires, ms-1000))
        db.execute('PRAGMA query_only=ON')
        out = report(db, now)
        self.assertNotIn('sensitive', json.dumps(out))
        self.assertEqual(len(out['products']), 6)
        item = out['products'][slug]
        self.assertEqual((item['current_jobs'], item['active_jobs'], item['budget_blocked'],
                          item['generated_versions']), (2, 1, 1, 4))
        self.assertEqual(item['ledger']['wallets'], 4)
        self.assertEqual(item['ledger']['credits_spent'], 64)
        self.assertEqual(item['stripe_linked'], dict(first_debit_day='2026-05-31',wallets=2,
            analyses=5,first_claims=1,credits_spent=48,eligible_7d=1,repeat_days_1_7=1,
            eligible_30d=1,active_days_24_30=1))


if __name__ == '__main__':
    unittest.main()
