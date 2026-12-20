#!/usr/bin/env python3
"""Read an existing UnitCostLab SQLite ledger. Never emit account IDs, labels or snapshots."""
import argparse
import datetime as dt
import json
import sqlite3
from pathlib import Path

PRODUCTS = (
    'geo-vs-seo-visibility-monitor', 'funded-hiring-velocity-monitor',
    'sec-rumor-earnings-clock', 'competitor-ad-angle-tracker',
    'saas-churn-trigger-digest', 'patent-prior-art-timeline',
)
# Count a wallet only after a positive Stripe event, never retroactively. An event
# is a billing signal, not proof of a settled external purchase or renewal.
USAGE = """
WITH paid AS (
    SELECT api_key_hash, min(julianday(created_at)) AS since
    FROM credit_events
    WHERE delta_credits>0 AND amount_usd>0
      AND (source GLOB 'stripe_new:*' OR source GLOB 'stripe:*')
      AND event_id NOT GLOB 'cs_test_*' AND lower(source) NOT LIKE '%test%'
    GROUP BY api_key_hash
), events AS (
    SELECT e.api_key_hash AS wallet, substr(e.source, instr(e.source, ':')+1) AS product,
           date(e.created_at) AS day, -e.delta_credits AS credits,
           e.source GLOB 'monitor_preview:*' AS preview,
           CASE WHEN julianday(e.created_at)>=p.since AND a.label IS NOT NULL
                 AND internal_label(a.label)=0 THEN 1 ELSE 0 END AS linked
    FROM credit_events e
    LEFT JOIN paid p USING(api_key_hash)
    LEFT JOIN api_accounts a USING(api_key_hash)
    WHERE e.delta_credits<0 AND julianday(e.created_at)<=julianday(:now)
      AND (e.source GLOB 'monitor_preview:*' OR e.source GLOB 'monitor_report:*')
), groups AS (
    SELECT *, 'ledger' AS cohort FROM events
    UNION ALL SELECT *, 'stripe_linked' AS cohort FROM events WHERE linked=1
), days AS (
    SELECT product,cohort,wallet,day, sum(preview) AS previews,
           sum(1-preview) AS claims, sum(credits) AS credits,
           min(day) OVER (PARTITION BY product,cohort,wallet) AS first_day
    FROM groups GROUP BY product,cohort,wallet,day
), wallets AS (
    SELECT product,cohort,wallet,first_day,sum(previews) AS previews,
           sum(claims) AS claims,sum(credits) AS credits,
           max(day BETWEEN date(first_day,'+1 day') AND date(first_day,'+7 days')) AS again7,
           max(day BETWEEN date(first_day,'+24 days') AND date(first_day,'+30 days')) AS late30
    FROM days GROUP BY product,cohort,wallet,first_day
)
SELECT product,cohort, min(first_day) AS first_debit_day, count(*) AS wallets,
       sum(previews) AS analyses, sum(claims) AS first_claims, sum(credits) AS credits_spent,
       sum(first_day<date(:now,'-7 days')) AS eligible_7d,
       sum(again7 AND first_day<date(:now,'-7 days')) AS repeat_days_1_7,
       sum(first_day<date(:now,'-30 days')) AS eligible_30d,
       sum(late30 AND first_day<date(:now,'-30 days')) AS active_days_24_30
FROM wallets GROUP BY product,cohort
"""
JOBS = """
SELECT product,count(*) AS current_jobs,
       sum(state='active' AND NOT budget_paused) AS active_jobs,
       sum(budget_paused) AS budget_blocked,
       sum(latest_version) AS generated_versions
FROM monitor_jobs WHERE expires_at>:ms AND created_at<=:ms GROUP BY product
"""


def internal_label(value):
    label = (value or '').casefold()
    return int(any(t in label for t in ('test', 'smoke', 'internal', 'sandbox', 'fixture',
                                        'demo', 'qa-', '验收', '测试', '内部', '自测')))


def report(db, now):
    db.row_factory = sqlite3.Row
    db.create_function('internal_label', 1, internal_label)
    timestamp = now.astimezone(dt.timezone.utc).isoformat()
    params = {'now': timestamp, 'ms': int(now.timestamp()*1000)}
    products = {}
    for name in PRODUCTS:
        products[name] = dict(current_jobs=0, active_jobs=0, budget_blocked=0, generated_versions=0)
        for cohort in ('ledger', 'stripe_linked'):
            products[name][cohort] = dict(first_debit_day=None, wallets=0, analyses=0,
                first_claims=0, credits_spent=0, eligible_7d=0, repeat_days_1_7=0,
                eligible_30d=0, active_days_24_30=0)
    for sql in (USAGE, JOBS):
        for row in db.execute(sql, params):
            values = dict(row)
            name = values.pop('product')
            if name not in products:
                raise ValueError('Unknown product in ledger. Verify catalog coverage.')
            if 'cohort' in values:
                cohort = values.pop('cohort')
                products[name][cohort].update(values)
            else:
                products[name].update(values)
    return {'as_of_utc': timestamp, 'stripe_linked_requires_reconciliation': True, 'products': products}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ledger', type=Path)
    path = parser.parse_args().ledger.resolve(strict=True)
    db = sqlite3.connect(path.as_uri() + '?mode=ro', uri=True, timeout=3)
    try:
        db.execute('PRAGMA query_only=ON')
        db.execute('BEGIN')
        print(json.dumps(report(db, dt.datetime.now(dt.timezone.utc)), indent=2))
    finally:
        db.close()


if __name__ == '__main__':
    main()
