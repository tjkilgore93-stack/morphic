import { eq } from 'drizzle-orm'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { db } from '@/lib/db'
import { chats } from '@/lib/db/schema'
import { RLSViolationError, withRLS } from '@/lib/db/with-rls'

const ownerUrl = process.env.DATABASE_URL
const restrictedUrl = process.env.DATABASE_RESTRICTED_URL
const enabled = Boolean(ownerUrl && restrictedUrl)

describe.skipIf(!enabled)('PostgreSQL RLS integration', () => {
  const suffix = `rls-it-${process.pid}-${Date.now()}`
  const userA = `${suffix}-user-a`
  const userB = `${suffix}-user-b`
  const chatA = `${suffix}-chat-a`
  const chatB = `${suffix}-chat-b`
  let owner: ReturnType<typeof postgres>

  beforeAll(async () => {
    owner = postgres(ownerUrl!, { max: 1, prepare: false })
    await owner`
      INSERT INTO chats (id, title, user_id, visibility)
      VALUES
        (${chatA}, 'RLS integration A', ${userA}, 'private'),
        (${chatB}, 'RLS integration B', ${userB}, 'private')
    `
  })

  afterAll(async () => {
    if (owner) {
      await owner`DELETE FROM chats WHERE id IN (${chatA}, ${chatB})`
      await owner.end()
    }
  })

  it('returns only the current user private rows', async () => {
    const rowsA = await withRLS(userA, tx =>
      tx.select().from(chats).where(eq(chats.id, chatA))
    )
    const crossUserRows = await withRLS(userA, tx =>
      tx.select().from(chats).where(eq(chats.id, chatB))
    )
    const rowsB = await withRLS(userB, tx =>
      tx.select().from(chats).where(eq(chats.id, chatB))
    )

    expect(rowsA.map(row => row.id)).toEqual([chatA])
    expect(crossUserRows).toEqual([])
    expect(rowsB.map(row => row.id)).toEqual([chatB])
  })

  it('denies private reads when no RLS identity is set', async () => {
    const rows = await db.select().from(chats).where(eq(chats.id, chatA))
    expect(rows).toEqual([])
  })

  it('rejects writes that claim another user as owner', async () => {
    await expect(
      withRLS(userA, tx =>
        tx.insert(chats).values({
          id: `${suffix}-forged`,
          title: 'Must be rejected',
          userId: userB,
          visibility: 'private'
        })
      )
    ).rejects.toBeInstanceOf(RLSViolationError)
  })

  it('does not retain a transaction-local identity after commit', async () => {
    const singleConnection = postgres(restrictedUrl!, {
      max: 1,
      prepare: false
    })

    try {
      await singleConnection.begin(async tx => {
        await tx`SELECT set_config('app.current_user_id', ${userA}, true)`
        const inside = await tx`
          SELECT current_setting('app.current_user_id', true) AS identity
        `
        expect(inside[0]?.identity).toBe(userA)
      })

      const afterCommit = await singleConnection`
        SELECT current_setting('app.current_user_id', true) AS identity
      `
      expect([null, '']).toContain(afterCommit[0]?.identity ?? null)
    } finally {
      await singleConnection.end()
    }
  })
})
