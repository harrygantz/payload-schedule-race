# Payload `defaultAfterSchedule` race: concurrent queues put back each other's `lastScheduledRun`

Minimal reproduction from the Payload 3.94.2 blank template (Postgres).

`src/payload.config.ts` has two scheduled tasks on two queues:

- `daily` (`0 0 3 * * *`) on queue `a`
- `everyMinute` on queue `b`

`repro.ts` runs `payload.jobs.handleSchedules({ queue: 'a' })` and `({ queue: 'b' })` at the same time, as `jobs.autoRun` does when both queues' crons fire together. It does this 20 times. Each tick stamps its own task, so both `lastScheduledRun` values should move forward every round.

They don't. `defaultAfterSchedule` writes the whole `payload-jobs-stats` global, built from the snapshot its tick read at the start. The queue that writes second puts back the other queue's old stamp. With a real cron, a daily task whose stamp goes back before its due time is queued again on the next tick.

## Run

```sh
pnpm install
# Postgres database, then:
echo "DATABASE_URL=postgres://user:pass@127.0.0.1:5432/payload_race" > .env
echo "PAYLOAD_SECRET=anything" >> .env
pnpm repro
```

Expected: `OK: all 40 stamps advanced`.
Actual: `BUG: 20 of 40 stamps were lost to the other queue's write`. See [repro-output.txt](repro-output.txt).
