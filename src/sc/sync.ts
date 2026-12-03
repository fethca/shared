import { fetchSCRatings, fetchSCWatched } from './client.js'
import { SCAccountModel } from './mongo.js'
import { SCAccount, Seen, Watched } from './zod.js'

const week = 7 * 24 * 60 * 60 * 1000

function findAccount(username: string) {
  return SCAccountModel.findOne({ username }).lean<SCAccount | null>()
}

export async function syncSC(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const { userId, watched: fetched, latest } = await fetchSCWatched(url, username)
  if (account && !Object.keys(fetched).length) return

  const now = new Date()
  const known = account?.watched ?? {}
  const firstSync = !account?.syncedAt

  const watchedDate = (id: string, { dateDone, rated, release }: Seen) => {
    if (dateDone || rated) return dateDone ?? rated
    if (!firstSync && !(id in known)) return now

    return known[id] ?? release
  }

  const watched: Watched = {}
  for (const [id, movie] of Object.entries(fetched)) watched[id] = watchedDate(id, movie) ?? null

  const update = { userId, watched, syncedAt: now, activityAt: latest ?? account?.activityAt }
  await SCAccountModel.updateOne({ username }, update, { upsert: true })
}

export async function syncSCActivity(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const fullSyncDue = !account?.syncedAt || Date.now() - account.syncedAt.getTime() > week
  if (!account?.userId || !account.activityAt || fullSyncDue) return syncSC(url, username)

  const options = { since: account.activityAt, pageSize: 50 }
  const { dates, latest } = await fetchSCRatings(url, account.userId, options)
  const added = Object.entries(dates).filter(([id]) => !account.watched[id])
  const watched = Object.fromEntries(added.map(([id, date]) => [`watched.${id}`, date]))

  const update = { ...watched, activityAt: latest ?? account.activityAt }
  await SCAccountModel.updateOne({ username }, { $set: update })
}
