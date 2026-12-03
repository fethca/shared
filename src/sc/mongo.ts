import mongoose, { Schema } from 'mongoose'

export type IWatched = Record<string, Date | null>

export type ISCAccount = {
  username: string
  userId?: number
  watched: IWatched
  syncedAt?: Date
  activityAt?: Date
}

export const SCAccountDBSchema = new Schema({
  username: { type: String, required: true, index: true, unique: true },
  userId: { type: Number },
  watched: { type: Map, of: Date, default: {} },
  syncedAt: { type: Date },
  activityAt: { type: Date },
})

export const SCAccount = mongoose.model('senscritique_account', SCAccountDBSchema)
