import { fetchSensCritiqueRatings, fetchSensCritiqueWatched, ISeen } from './client.js'
import { ISensCritiqueAccount, IWatched, SensCritiqueAccount } from './mongo.js'

const week = 7 * 24 * 60 * 60 * 1000

function findAccount(username: string) {
  return SensCritiqueAccount.findOne({ username }).lean<ISensCritiqueAccount | null>()
}

export async function syncSensCritique(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const { userId, watched: fetched, latest } = await fetchSensCritiqueWatched(url, username)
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
  await SensCritiqueAccount.updateOne(
    { username },
    { userId, watched, syncedAt: now, activityAt: latest ?? account?.activityAt },
    { upsert: true },
  )
}

export async function syncSensCritiqueActivity(url: string, username: string): Promise<void> {
  const account = await findAccount(username)
  const fullSyncDue = !account?.syncedAt || Date.now() - account.syncedAt.getTime() > week
  if (!account?.userId || !account.activityAt || fullSyncDue) return syncSensCritique(url, username)

  const { dates, latest } = await fetchSensCritiqueRatings(url, account.userId, {
    since: account.activityAt,
    pageSize: 50,
  })
  const added = Object.entries(dates).filter(([id]) => !account.watched[id])
  const update = Object.fromEntries(added.map(([id, date]) => [`watched.${id}`, date]))
  await SensCritiqueAccount.updateOne({ username }, { $set: { ...update, activityAt: latest ?? account.activityAt } })
}
