/**
 * Two queues handle their schedules at the same moment, as `jobs.autoRun` does when
 * both queues' crons fire in the same second. Each tick reads `payload-jobs-stats`,
 * then `defaultAfterSchedule` writes the WHOLE global back from that snapshot, so the
 * second write puts back the first queue's old `lastScheduledRun`.
 */
import 'dotenv/config'
import { getPayload } from 'payload'

import config from './src/payload.config'

const payload = await getPayload({ config })

type Q = Record<string, { tasks?: Record<string, { lastScheduledRun?: string }> }>
const read = async (): Promise<Q> =>
  ((await payload.findGlobal({ slug: 'payload-jobs-stats' })) as any).stats?.scheduledRuns
    ?.queues ?? {}
const clearJobs = () =>
  payload.delete({ collection: 'payload-jobs', where: { id: { exists: true } } })

// Start clean: no jobs, no stamps; give each queue one stamp
await clearJobs()
await payload.db.drizzle.execute(`DELETE FROM "payload_jobs_stats"`)
await payload.jobs.handleSchedules({ queue: 'a' }) // creates the global row
await payload.jobs.handleSchedules({ queue: 'a' })
await payload.jobs.handleSchedules({ queue: 'b' })
await clearJobs()
// Both queues tick at the same moment, as autoRun does when their crons coincide.
// Each tick stamps its own task, so BOTH stamps should move forward every time.
const ROUNDS = 20
let lost = 0
for (let round = 1; round <= ROUNDS; round++) {
  const before = await read()
  await Promise.all([
    payload.jobs.handleSchedules({ queue: 'a' }),
    payload.jobs.handleSchedules({ queue: 'b' }),
  ])
  const after = await read()
  await clearJobs()
  for (const [q, t] of [
    ['a', 'daily'],
    ['b', 'everyMinute'],
  ] as const) {
    const was = before[q]?.tasks?.[t]?.lastScheduledRun
    const now = after[q]?.tasks?.[t]?.lastScheduledRun
    if (now === was) {
      lost++
      console.log(`round ${round}: queue "${q}" stamp put back to ${was} (other queue's write)`)
    }
  }
}
console.log(
  lost
    ? `BUG: ${lost} of ${ROUNDS * 2} stamps were lost to the other queue's write`
    : `OK: all ${ROUNDS * 2} stamps advanced`,
)
process.exit(lost ? 1 : 0)
