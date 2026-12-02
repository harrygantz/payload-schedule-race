import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'

import { Users } from './collections/Users'
import { Media } from './collections/Media'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Users, Media],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL || '' },
  }),
  jobs: {
    tasks: [
      {
        // Due once a day
        slug: 'daily',
        handler: async () => ({ output: {} }),
        schedule: [{ cron: '0 0 3 * * *', queue: 'a' }],
      },
      {
        slug: 'everyMinute',
        handler: async () => ({ output: {} }),
        schedule: [{ cron: '0 * * * * *', queue: 'b' }],
      },
    ],
  },
  sharp,
  plugins: [],
})
