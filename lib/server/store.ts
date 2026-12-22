import { MongoClient, type Collection } from "mongodb";
import type { NetworkEvent, Stock } from "../network";

export interface NetworkState { version: number; stock: Record<string, Stock>; events: NetworkEvent[] }

export interface Store {
  readonly saved: boolean;
  /** False when the database already holds as many networks as it should. */
  hasRoom(): Promise<boolean>;
  load(id: string): Promise<NetworkState | null>;
  /** Writes only if the stored version is still `state.version - 1`. */
  save(id: string, state: NetworkState): Promise<boolean>;
}

interface NetworkDoc extends NetworkState { _id: string; expiresAt: Date }

const KEEP_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_NETWORKS = 40_000; // keeps a free 512 MB cluster well below its limit
const DUPLICATE_KEY = 11000;

export class MongoStore implements Store {
  readonly saved = true;
  private constructor(private readonly networks: Collection<NetworkDoc>) {}

  static async connect(uri: string, database: string): Promise<{ store: MongoStore; client: MongoClient }> {
    const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 8000, maxPoolSize: 5 }).connect();
    const networks = client.db(database).collection<NetworkDoc>("networks");
    await networks.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    return { store: new MongoStore(networks), client };
  }

  async hasRoom() { return (await this.networks.estimatedDocumentCount()) < MAX_NETWORKS; }

  async load(id: string) {
    const doc = await this.networks.findOne({ _id: id });
    return doc && { version: doc.version, stock: doc.stock, events: doc.events };
  }

  async save(id: string, state: NetworkState) {
    const doc = { ...state, expiresAt: new Date(Date.now() + KEEP_MS) };
    try {
      if (state.version === 1) {
        await this.networks.insertOne({ _id: id, ...doc });
        return true;
      }
      return (await this.networks.replaceOne({ _id: id, version: state.version - 1 }, doc)).matchedCount === 1;
    } catch (error) {
      if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
      throw error;
    }
  }
}

/** Used in tests and when no database is configured. The page says so when this is active. */
export class MemoryStore implements Store {
  readonly saved = false;
  private readonly networks = new Map<string, NetworkState>();
  private static readonly LIMIT = 2000;

  async hasRoom() { return true; } // the oldest network makes way

  async load(id: string) { return this.networks.get(id) ?? null; }

  async save(id: string, state: NetworkState) {
    if ((this.networks.get(id)?.version ?? 0) !== state.version - 1) return false;
    if (this.networks.size >= MemoryStore.LIMIT && !this.networks.has(id)) {
      this.networks.delete(this.networks.keys().next().value!);
    }
    this.networks.set(id, state);
    return true;
  }
}

const shared = globalThis as typeof globalThis & { atmStore?: Promise<Store> };

export function getStore(): Promise<Store> {
  if (!shared.atmStore) {
    const uri = process.env.MONGODB_URI;
    shared.atmStore = uri
      ? MongoStore.connect(uri, process.env.MONGODB_DB ?? "smart_atm").then((c) => c.store)
      : Promise.resolve(new MemoryStore());
    shared.atmStore.catch(() => { shared.atmStore = undefined; }); // try again on the next request
  }
  return shared.atmStore;
}
