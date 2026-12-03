import { z } from 'zod'
import { collectionSchema, feedSchema, Ratings, RatingsOptions, Seen, userSchema } from './zod.js'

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

export function parseReleaseDate(release?: string | null | 0): Date | null {
  const [year, month, day] = release ? release.split('-') : []
  if (!/^\d{4}$/.test(year ?? '')) return null
  const orFirst = (part?: string) => (Number(part) ? part : '01')
  const date = new Date(`${year}-${orFirst(month)}-${orFirst(day)}`)
  return isNaN(date.getTime()) ? null : date
}

async function graphql<T extends z.ZodType>(url: string, schema: T, query: string, variables: object) {
  const body = JSON.stringify({ query, variables })
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
  if (!response.ok) throw new Error(`SensCritique answered ${response.status}`)
  const json = await response.json()
  return schema.parse(json)
}

export async function fetchSCUserId(url: string, username: string): Promise<number> {
  const { data } = await graphql(url, userSchema, userQuery, { username })
  const { user } = data
  if (!user) throw new Error(`Unknown SensCritique user ${username}`)

  return user.id
}

async function fetchCollection(url: string, username: string) {
  const seen: Record<string, Seen> = {}

  for (let offset = 0; ; offset += collectionPageSize) {
    const variables = { username, limit: collectionPageSize, offset, universe: 'movie', action: 'DONE' }
    const { data } = await graphql(url, collectionSchema, collectionQuery, variables)
    const { user } = data
    if (!user) throw new Error(`Unknown SensCritique user ${username}`)
    const { products, total } = user.collection

    for (const { id, dateRelease, dateReleaseOriginal, yearOfProduction, otherUserInfos } of products) {
      const release = dateReleaseOriginal ?? dateRelease ?? (yearOfProduction && `${yearOfProduction}`)
      seen[id] = { dateDone: otherUserInfos?.dateDone ?? null, release: parseReleaseDate(release) }
    }

    if (offset + collectionPageSize >= total) return { userId: user.id, seen }
  }
}

export async function fetchSCRatings(url: string, userId: number, options: RatingsOptions = {}): Promise<Ratings> {
  const { since, pageSize = feedPageSize } = options
  const ratings: Ratings = { dates: {} }

  for (let offset = 0; ; offset += pageSize) {
    const variables = { limit: pageSize, offset, universes: ['movie'], userId }
    const { data } = await graphql(url, feedSchema, feedQuery, variables)
    const groups = data.feed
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

export async function fetchSCWatched(url: string, username: string) {
  const { userId, seen } = await fetchCollection(url, username)
  const ratings = await fetchSCRatings(url, userId)
  const watched: Record<string, Seen> = {}
  for (const [id, movie] of Object.entries(seen)) watched[id] = { ...movie, rated: ratings.dates[id] }

  return { userId, watched, latest: ratings.latest }
}
