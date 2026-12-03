import { z } from 'zod'

const collectionPageSize = 1000
const feedPageSize = 2000

const userQuery = `query User($username: String!) { user(username: $username) { id } }`

const collectionQuery = `query UserCollection($username: String!, $limit: Int, $offset: Int, $universe: String, $action: ProductAction) {
  user(username: $username) {
    id
    collection(limit: $limit, offset: $offset, universe: $universe, action: $action) {
      total
      products { id dateRelease dateReleaseOriginal yearOfProduction otherUserInfos(username: $username) { dateDone } }
    }
  }
}`

const feedQuery = `query Feed($limit: Int, $offset: Int, $universes: [String], $userId: Int) {
  feed(grouped: false, limit: $limit, offset: $offset, universes: $universes, userId: $userId) {
    feeds { dateCreation rating product { id } }
  }
}`

const userSchema = z.object({ data: z.object({ user: z.object({ id: z.number() }).nullable() }) })

const collectionSchema = z.object({
  data: z.object({
    user: z
      .object({
        id: z.number(),
        collection: z.object({
          total: z.number(),
          products: z.array(
            z.object({
              id: z.number(),
              dateRelease: z.string().nullable(),
              dateReleaseOriginal: z.string().nullable(),
              yearOfProduction: z.number().nullable(),
              otherUserInfos: z.object({ dateDone: z.coerce.date().nullable() }).nullable(),
            }),
          ),
        }),
      })
      .nullable(),
  }),
})

const feedSchema = z.object({
  data: z.object({
    feed: z.array(
      z.object({
        feeds: z.array(
          z.object({
            dateCreation: z.coerce.date(),
            rating: z.number().nullable(),
            product: z.object({ id: z.number() }).nullable(),
          }),
        ),
      }),
    ),
  }),
})

export type ISeen = { dateDone: Date | null; release: Date | null; rated?: Date }
export type IRatings = { dates: Record<string, Date>; latest?: Date }

export function parseReleaseDate(release?: string | null | 0): Date | null {
  const [year, month, day] = release ? release.split('-') : []
  if (!/^\d{4}$/.test(year ?? '')) return null
  const orFirst = (part?: string) => (Number(part) ? part : '01')
  const date = new Date(`${year}-${orFirst(month)}-${orFirst(day)}`)
  return isNaN(date.getTime()) ? null : date
}

async function graphql(url: string, query: string, variables: object): Promise<unknown> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  })
  if (!response.ok) throw new Error(`SensCritique answered ${response.status}`)
  return response.json()
}

export async function fetchSensCritiqueUserId(url: string, username: string): Promise<number> {
  const { user } = userSchema.parse(await graphql(url, userQuery, { username })).data
  if (!user) throw new Error(`Unknown SensCritique user ${username}`)
  return user.id
}

async function fetchCollection(url: string, username: string) {
  const seen: Record<string, ISeen> = {}
  for (let offset = 0; ; offset += collectionPageSize) {
    const variables = { username, limit: collectionPageSize, offset, universe: 'movie', action: 'DONE' }
    const { user } = collectionSchema.parse(await graphql(url, collectionQuery, variables)).data
    if (!user) throw new Error(`Unknown SensCritique user ${username}`)
    for (const { id, dateRelease, dateReleaseOriginal, yearOfProduction, otherUserInfos } of user.collection.products) {
      const release = dateReleaseOriginal ?? dateRelease ?? (yearOfProduction && `${yearOfProduction}`)
      seen[id] = { dateDone: otherUserInfos?.dateDone ?? null, release: parseReleaseDate(release) }
    }
    if (offset + collectionPageSize >= user.collection.total) return { userId: user.id, seen }
  }
}

export async function fetchSensCritiqueRatings(
  url: string,
  userId: number,
  { since, pageSize = feedPageSize }: { since?: Date; pageSize?: number } = {},
): Promise<IRatings> {
  const ratings: IRatings = { dates: {} }
  for (let offset = 0; ; offset += pageSize) {
    const variables = { limit: pageSize, offset, universes: ['movie'], userId }
    const groups = feedSchema.parse(await graphql(url, feedQuery, variables)).data.feed
    const feeds = groups.flatMap(({ feeds }) => feeds)
    for (const { dateCreation, rating, product } of feeds) {
      if (since && dateCreation <= since) return ratings
      if (!ratings.latest || ratings.latest < dateCreation) ratings.latest = dateCreation
      if (rating === null || !product) continue
      if (!ratings.dates[product.id] || ratings.dates[product.id] < dateCreation)
        ratings.dates[product.id] = dateCreation
    }
    if (groups.length < pageSize) return ratings
  }
}

export async function fetchSensCritiqueWatched(url: string, username: string) {
  const { userId, seen } = await fetchCollection(url, username)
  const ratings = await fetchSensCritiqueRatings(url, userId)
  const watched = Object.fromEntries(
    Object.entries(seen).map(([id, movie]) => [id, { ...movie, rated: ratings.dates[id] }]),
  )
  return { userId, watched, latest: ratings.latest }
}
