import mongoose from "mongoose";

type Cache = { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };

const globalCache = globalThis as typeof globalThis & { __halyardMongoose?: Cache };

export async function connectDB(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set");

  if (!globalCache.__halyardMongoose) globalCache.__halyardMongoose = { conn: null, promise: null };
  const cache = globalCache.__halyardMongoose;
  if (cache.conn) return cache.conn;

  if (!cache.promise) {
    cache.promise = mongoose.connect(uri, {
      dbName: process.env.MONGODB_DB || undefined,
      bufferCommands: false,
    });
  }
  cache.conn = await cache.promise;
  return cache.conn;
}
