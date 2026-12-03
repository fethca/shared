import { fetchSCRatings, fetchSCWatched } from './client.js'
import { SCAccount } from './mongo.js'
import { ISCAccount, ISeen, IWatched } from './zod.js'

const week = 7 * 24 * 60 * 60 * 1000

function findAccount(username: string) {
  return SCAccount.findOne({ username }).lean<ISCAccount | null>()
}

export async function syncSC(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const { userId, watched: fetched, latest } = await fetchSCWatched(url, username)
  if (account && !Object.keys(fetched).length) return
  const now = new Date()
  const known = account?.watched ?? {}
  const firstSync = !account?.syncedAt

  const watchedDate = (id: string, { dateDone, rated, release }: ISeen) => {
    if (dateDone || rated) return dateDone ?? rated
    if (!firstSync && !(id in known)) return now
    return known[id] ?? release
  }

  const watched: IWatched = {}
  for (const [id, movie] of Object.entries(fetched)) watched[id] = watchedDate(id, movie) ?? null
  await SCAccount.updateOne(
    { username },
    { userId, watched, syncedAt: now, activityAt: latest ?? account?.activityAt },
    { upsert: true },
  )
}

export async function syncSCActivity(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const fullSyncDue = !account?.syncedAt || Date.now() - account.syncedAt.getTime() > week
  if (!account?.userId || !account.activityAt || fullSyncDue) return syncSC(url, username)

  const { dates, latest } = await fetchSCRatings(url, account.userId, {
    since: account.activityAt,
    pageSize: 50,
  })
  const added = Object.entries(dates).filter(([id]) => !account.watched[id])
  const update = Object.fromEntries(added.map(([id, date]) => [`watched.${id}`, date]))
  await SCAccount.updateOne({ username }, { $set: { ...update, activityAt: latest ?? account.activityAt } })
}
