import mongoose from "mongoose";
import { getMongoUri } from "./env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __foundlyMongooseCache: MongooseCache | undefined;
}

const cached: MongooseCache = globalThis.__foundlyMongooseCache ?? {
  conn: null,
  promise: null,
};

globalThis.__foundlyMongooseCache = cached;

/**
 * Connects to MongoDB using a global connection cache to safely reuse
 * connections across Next.js server hot reloads and route invocations.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    cached.conn = mongoose;
    return mongoose;
  }
  cached.conn = null;

  if (!cached.promise) {
    const uri = getMongoUri();
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 20000,
      })
      .then((m) => {
        cached.conn = m;
        return m;
      })
      .catch((err) => {
        cached.promise = null;
        throw err;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
