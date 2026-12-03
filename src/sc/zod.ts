import { z } from 'zod'

export const userSchema = z.object({ data: z.object({ user: z.object({ id: z.number() }).nullable() }) })

export const collectionSchema = z.object({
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

export const feedSchema = z.object({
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

export type Watched = Record<string, Date | null>

export type SCAccount = {
  username: string
  userId?: number
  watched: Watched
  syncedAt?: Date
  activityAt?: Date
}

export type Seen = { dateDone: Date | null; release: Date | null; rated?: Date }
export type Ratings = { dates: Record<string, Date>; latest?: Date }
export type RatingsOptions = { since?: Date; pageSize?: number }
