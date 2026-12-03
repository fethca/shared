import mongoose, { Schema } from 'mongoose'

export const SCAccountDBSchema = new Schema({
  username: { type: String, required: true, index: true, unique: true },
  userId: { type: Number },
  watched: { type: Map, of: Date, default: {} },
  syncedAt: { type: Date },
  activityAt: { type: Date },
})

export const SCAccountModel = mongoose.model('senscritique_account', SCAccountDBSchema)
