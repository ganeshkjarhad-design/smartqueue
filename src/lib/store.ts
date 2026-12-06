import crypto from "crypto";
import {
  formatTokenCode,
  isValidServiceSlug,
  SERVICE_MAP,
  SERVICES,
} from "./services-config";
import type {
  PublicQueueToken,
  QueueToken,
  ServiceDisplayData,
  ServicePublicSummary,
  ServiceSlug,
  StaffServiceResponse,
  StorageMode,
  TokenStatusResponse,
} from "./types";

interface ServiceState {
  counter: number;
  paused: boolean;
  nowServingTokenId: string | null;
  tokens: QueueToken[];
}

interface MemoryRoot {
  services: Record<ServiceSlug, ServiceState>;
  locks: Record<ServiceSlug, Promise<void>>;
}

const globalStore = globalThis as typeof globalThis & {
  __smartqueueMemoryStore?: MemoryRoot;
};

export class StoreError extends Error {
  status: number;
  code: string;
  existingTokenId?: string;

  constructor(
    message: string,
    status = 400,
    code = "BAD_REQUEST",
    existingTokenId?: string
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.existingTokenId = existingTokenId;
  }
}

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL?.trim() ||
    process.env.KV_REST_API_URL?.trim();
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN?.trim() ||
    process.env.KV_REST_API_TOKEN?.trim();
  if (url && token) {
    return { url: url.replace(/\/+$/, ""), token };
  }
  return null;
}

export function getStorageMode(): StorageMode {
  return getRedisConfig() ? "redis" : "memory";
}

async function redisCommand<T = unknown>(
  args: (string | number)[]
): Promise<T> {
  const cfg = getRedisConfig();
  if (!cfg) {
    throw new Error("Redis is not configured");
  }
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Redis error ${res.status}`);
  }
  const data = (await res.json()) as { result: T; error?: string };
  if (data.error) {
    throw new Error(data.error);
  }
  return data.result;
}

function createSeedServiceState(slug: ServiceSlug): ServiceState {
  const cfg = SERVICE_MAP[slug];
  const now = Date.now();
  const min = 60_000;

  const sampleNames: Record<ServiceSlug, string[]> = {
    "hospital-opd": ["Aarav M.", "Priya S.", "Rohan K.", "Meera D.", "Kabir N."],
    bank: ["Neha R.", "Vikram P.", "Sana T.", "Dev L.", "Ishaan V."],
    "college-office": ["Ananya G.", "Siddharth B.", "Tara J.", "Kunal W.", "Diya C."],
  };

  const names = sampleNames[slug];
  const tokens: QueueToken[] = [
    {
      id: `${slug}-seed-1`,
      serviceSlug: slug,
      sequenceNumber: 1,
      code: formatTokenCode(cfg.prefix, 1),
      name: names[0],
      browserId: `seed-${slug}-1`,
      status: "completed",
      priority: false,
      createdAt: now - 28 * min,
      calledAt: now - 22 * min,
      completedAt: now - 17 * min,
      recalledAt: null,
    },
    {
      id: `${slug}-seed-2`,
      serviceSlug: slug,
      sequenceNumber: 2,
      code: formatTokenCode(cfg.prefix, 2),
      name: names[1],
      browserId: `seed-${slug}-2`,
      status: "completed",
      priority: false,
      createdAt: now - 20 * min,
      calledAt: now - 15 * min,
      completedAt: now - 10 * min,
      recalledAt: null,
    },
    {
      id: `${slug}-seed-3`,
      serviceSlug: slug,
      sequenceNumber: 3,
      code: formatTokenCode(cfg.prefix, 3),
      name: names[2],
      browserId: `seed-${slug}-3`,
      status: "called",
      priority: false,
      createdAt: now - 11 * min,
      calledAt: now - 3 * min,
      completedAt: null,
      recalledAt: null,
    },
    {
      id: `${slug}-seed-4`,
      serviceSlug: slug,
      sequenceNumber: 4,
      code: formatTokenCode(cfg.prefix, 4),
      name: names[3],
      browserId: `seed-${slug}-4`,
      status: "waiting",
      priority: false,
      createdAt: now - 6 * min,
      calledAt: null,
      completedAt: null,
      recalledAt: null,
    },
    {
      id: `${slug}-seed-5`,
      serviceSlug: slug,
      sequenceNumber: 5,
      code: formatTokenCode(cfg.prefix, 5),
      name: names[4],
      browserId: `seed-${slug}-5`,
      status: "waiting",
      priority: false,
      createdAt: now - 2 * min,
      calledAt: null,
      completedAt: null,
      recalledAt: null,
    },
  ];

  return {
    counter: 5,
    paused: false,
    nowServingTokenId: `${slug}-seed-3`,
    tokens,
  };
}

function toPublicToken(token: QueueToken): PublicQueueToken {
  const { browserId: _omit, ...rest } = token;
  void _omit;
  return rest;
}

/** Reset the in-memory store (used by automated test suites). */
export function resetStoreForTesting(): void {
  globalStore.__smartqueueMemoryStore = undefined;
}

function getMemoryRoot(): MemoryRoot {
  if (!globalStore.__smartqueueMemoryStore) {
    globalStore.__smartqueueMemoryStore = {
      services: {
        "hospital-opd": createSeedServiceState("hospital-opd"),
        bank: createSeedServiceState("bank"),
        "college-office": createSeedServiceState("college-office"),
      },
      locks: {
        "hospital-opd": Promise.resolve(),
        bank: Promise.resolve(),
        "college-office": Promise.resolve(),
      },
    };
  }
  return globalStore.__smartqueueMemoryStore;
}

async function withServiceLock<T>(
  slug: ServiceSlug,
  fn: () => Promise<T>
): Promise<T> {
  const root = getMemoryRoot();
  const prev = root.locks[slug];
  let release!: () => void;
  root.locks[slug] = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function readServiceState(slug: ServiceSlug): Promise<ServiceState> {
  if (getStorageMode() === "redis") {
    const key = `smartqueue:v1:state:${slug}`;
    const raw = await redisCommand<string | null>(["GET", key]);
    if (raw) {
      return JSON.parse(raw) as ServiceState;
    }
    const seeded = createSeedServiceState(slug);
    await redisCommand(["SETNX", `smartqueue:v1:counter:${slug}`, seeded.counter]);
    await redisCommand(["SETNX", key, JSON.stringify(seeded)]);
    const after = await redisCommand<string | null>(["GET", key]);
    return after ? (JSON.parse(after) as ServiceState) : seeded;
  }
  return getMemoryRoot().services[slug];
}

async function writeServiceState(
  slug: ServiceSlug,
  state: ServiceState
): Promise<void> {
  if (getStorageMode() === "redis") {
    await redisCommand([
      "SET",
      `smartqueue:v1:state:${slug}`,
      JSON.stringify(state),
    ]);
    return;
  }
  getMemoryRoot().services[slug] = state;
}

async function nextAtomicSequence(slug: ServiceSlug, state: ServiceState): Promise<number> {
  if (getStorageMode() === "redis") {
    const counterKey = `smartqueue:v1:counter:${slug}`;
    await redisCommand(["SETNX", counterKey, state.counter]);
    const next = await redisCommand<number>(["INCR", counterKey]);
    state.counter = next;
    return next;
  }
  state.counter += 1;
  return state.counter;
}

function getWaitingQueue(state: ServiceState): QueueToken[] {
  return state.tokens
    .filter((t) => t.status === "waiting")
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      return a.sequenceNumber - b.sequenceNumber;
    });
}

function getNowServingToken(state: ServiceState): QueueToken | null {
  if (!state.nowServingTokenId) return null;
  const found = state.tokens.find(
    (t) => t.id === state.nowServingTokenId && t.status === "called"
  );
  return found ?? null;
}

function computeStats(slug: ServiceSlug, state: ServiceState) {
  const cfg = SERVICE_MAP[slug];
  const waitingQueue = getWaitingQueue(state);
  const nowServingToken = getNowServingToken(state);
  const completedTokens = state.tokens.filter((t) => t.status === "completed");
  const skippedTokens = state.tokens.filter((t) => t.status === "skipped");

  const waitDurations = completedTokens
    .filter((t) => typeof t.calledAt === "number")
    .map((t) => Math.max(1, ((t.calledAt as number) - t.createdAt) / 60_000));

  const avgWaitMinutes =
    waitDurations.length > 0
      ? Number(
          (
            waitDurations.reduce((acc, v) => acc + v, 0) / waitDurations.length
          ).toFixed(1)
        )
      : cfg.avgServiceMinutes;

  const summary: ServicePublicSummary = {
    slug: cfg.slug,
    name: cfg.name,
    shortName: cfg.shortName,
    prefix: cfg.prefix,
    avgServiceMinutes: cfg.avgServiceMinutes,
    description: cfg.description,
    location: cfg.location,
    accentHex: cfg.accentHex,
    paused: state.paused,
    nowServingCode: nowServingToken ? nowServingToken.code : "---",
    nowServingSequence: nowServingToken ? nowServingToken.sequenceNumber : 0,
    waitingCount: waitingQueue.length,
    estimatedWaitMinutes: waitingQueue.length * cfg.avgServiceMinutes,
    servedToday: completedTokens.length,
    avgWaitMinutes,
  };

  return {
    summary,
    waitingQueue,
    nowServingToken,
    completedCount: completedTokens.length,
    skippedCount: skippedTokens.length,
  };
}

export async function listServicesSummary(): Promise<{
  services: ServicePublicSummary[];
  storageMode: StorageMode;
}> {
  const summaries = await Promise.all(
    SERVICES.map(async (svc) => {
      const state = await readServiceState(svc.slug);
      return computeStats(svc.slug, state).summary;
    })
  );
  return { services: summaries, storageMode: getStorageMode() };
}

export async function getServiceDisplayData(
  slug: ServiceSlug
): Promise<ServiceDisplayData> {
  const state = await readServiceState(slug);
  const { summary, waitingQueue, nowServingToken } = computeStats(slug, state);
  const recentCalled = state.tokens
    .filter((t) => t.status === "completed" || t.status === "called")
    .sort((a, b) => (b.calledAt ?? b.createdAt) - (a.calledAt ?? a.createdAt))
    .slice(0, 5);

  return {
    service: summary,
    nowServingToken: nowServingToken ? toPublicToken(nowServingToken) : null,
    nextUpTokens: waitingQueue.slice(0, 5).map(toPublicToken),
    recentCalled: recentCalled.map(toPublicToken),
    storageMode: getStorageMode(),
  };
}

export async function bookToken(params: {
  serviceSlug: ServiceSlug;
  name: string;
  browserId: string;
  priority?: boolean;
}): Promise<TokenStatusResponse> {
  const { serviceSlug, name, browserId, priority = false } = params;
  if (!isValidServiceSlug(serviceSlug)) {
    throw new StoreError("Unknown service.", 404, "SERVICE_NOT_FOUND");
  }

  return withServiceLock(serviceSlug, async () => {
    const state = await readServiceState(serviceSlug);
    if (state.paused && !priority) {
      throw new StoreError(
        "This queue is currently paused by staff. Please check back shortly.",
        409,
        "QUEUE_PAUSED"
      );
    }

    if (!priority) {
      const existing = state.tokens.find(
        (t) =>
          t.browserId === browserId &&
          (t.status === "waiting" || t.status === "called")
      );
      if (existing) {
        throw new StoreError(
          `You already have an active token (${existing.code}) for this service.`,
          409,
          "DUPLICATE_ACTIVE_TOKEN",
          existing.id
        );
      }
    }

    const cfg = SERVICE_MAP[serviceSlug];
    const seq = await nextAtomicSequence(serviceSlug, state);
    const code = formatTokenCode(cfg.prefix, seq);
    const shortRand = crypto.randomBytes(3).toString("hex");
    const token: QueueToken = {
      id: `${serviceSlug}-${seq}-${shortRand}`,
      serviceSlug,
      sequenceNumber: seq,
      code,
      name: name.trim() || "Guest",
      browserId: priority ? `staff-priority-${crypto.randomUUID()}` : browserId,
      status: "waiting",
      priority,
      createdAt: Date.now(),
      calledAt: null,
      completedAt: null,
      recalledAt: null,
    };

    state.tokens.push(token);
    await writeServiceState(serviceSlug, state);

    const { summary, waitingQueue, nowServingToken } = computeStats(
      serviceSlug,
      state
    );
    const idx = waitingQueue.findIndex((t) => t.id === token.id);
    const peopleAhead = Math.max(0, idx) + (nowServingToken ? 1 : 0);

    return {
      token: toPublicToken(token),
      service: summary,
      peopleAhead,
      estimatedWaitMinutes: peopleAhead * cfg.avgServiceMinutes,
      nowServingCode: summary.nowServingCode,
      nowServingSequence: summary.nowServingSequence,
      storageMode: getStorageMode(),
    };
  });
}

function findServiceFromTokenId(tokenId: string): ServiceSlug | null {
  for (const svc of SERVICES) {
    if (tokenId.startsWith(`${svc.slug}-`)) {
      return svc.slug;
    }
  }
  return null;
}

export async function getTokenStatus(
  tokenId: string
): Promise<TokenStatusResponse> {
  const guessedSlug = findServiceFromTokenId(tokenId);
  const slugsToCheck = guessedSlug
    ? [guessedSlug]
    : SERVICES.map((s) => s.slug);

  for (const slug of slugsToCheck) {
    const state = await readServiceState(slug);
    const token = state.tokens.find((t) => t.id === tokenId);
    if (token) {
      const { summary, waitingQueue, nowServingToken } = computeStats(
        slug,
        state
      );
      let peopleAhead = 0;
      if (token.status === "waiting") {
        const idx = waitingQueue.findIndex((t) => t.id === token.id);
        peopleAhead = Math.max(0, idx) + (nowServingToken ? 1 : 0);
      }
      return {
        token: toPublicToken(token),
        service: summary,
        peopleAhead,
        estimatedWaitMinutes: peopleAhead * summary.avgServiceMinutes,
        nowServingCode: summary.nowServingCode,
        nowServingSequence: summary.nowServingSequence,
        storageMode: getStorageMode(),
      };
    }
  }

  throw new StoreError("Token not found.", 404, "TOKEN_NOT_FOUND");
}

export async function findActiveTokenForBrowser(
  serviceSlug: ServiceSlug,
  browserId: string
): Promise<TokenStatusResponse | null> {
  const state = await readServiceState(serviceSlug);
  const token = state.tokens.find(
    (t) =>
      t.browserId === browserId &&
      (t.status === "waiting" || t.status === "called")
  );
  if (!token) return null;
  return getTokenStatus(token.id);
}

export async function cancelToken(
  tokenId: string,
  browserId?: string
): Promise<TokenStatusResponse> {
  const guessedSlug = findServiceFromTokenId(tokenId);
  const slugsToCheck = guessedSlug
    ? [guessedSlug]
    : SERVICES.map((s) => s.slug);

  for (const slug of slugsToCheck) {
    const result = await withServiceLock(slug, async () => {
      const state = await readServiceState(slug);
      const token = state.tokens.find((t) => t.id === tokenId);
      if (!token) return null;

      if (!browserId || (token.browserId !== browserId && !token.browserId.startsWith("staff-"))) {
        throw new StoreError(
          "This token belongs to another browser session.",
          403,
          "FORBIDDEN"
        );
      }

      if (token.status !== "waiting" && token.status !== "called") {
        throw new StoreError(
          `Cannot cancel a token that is already ${token.status}.`,
          409,
          "INVALID_STATE"
        );
      }

      token.status = "cancelled";
      if (state.nowServingTokenId === token.id) {
        state.nowServingTokenId = null;
      }
      await writeServiceState(slug, state);
      const { summary } = computeStats(slug, state);
      return {
        token: toPublicToken(token),
        service: summary,
        peopleAhead: 0,
        estimatedWaitMinutes: 0,
        nowServingCode: summary.nowServingCode,
        nowServingSequence: summary.nowServingSequence,
        storageMode: getStorageMode(),
      };
    });
    if (result) return result;
  }

  throw new StoreError("Token not found.", 404, "TOKEN_NOT_FOUND");
}

export async function getStaffServiceState(
  slug: ServiceSlug
): Promise<StaffServiceResponse> {
  const state = await readServiceState(slug);
  const {
    summary,
    waitingQueue,
    nowServingToken,
    completedCount,
    skippedCount,
  } = computeStats(slug, state);

  const recentHistory = state.tokens
    .filter((t) => t.status !== "waiting" && t.id !== state.nowServingTokenId)
    .sort((a, b) => (b.completedAt ?? b.calledAt ?? b.createdAt) - (a.completedAt ?? a.calledAt ?? a.createdAt))
    .slice(0, 12);

  return {
    service: summary,
    nowServingToken: nowServingToken ? toPublicToken(nowServingToken) : null,
    waitingQueue: waitingQueue.map(toPublicToken),
    recentHistory: recentHistory.map(toPublicToken),
    analytics: {
      servedToday: completedCount,
      avgWaitMinutes: summary.avgWaitMinutes,
      waitingCount: waitingQueue.length,
      skippedToday: skippedCount,
      completedToday: completedCount,
    },
    storageMode: getStorageMode(),
  };
}

export type StaffActionType =
  | "call_next"
  | "complete"
  | "skip"
  | "recall"
  | "toggle_pause"
  | "priority_token";

export async function performStaffAction(params: {
  slug: ServiceSlug;
  action: StaffActionType;
  tokenId?: string;
  name?: string;
}): Promise<StaffServiceResponse> {
  const { slug, action, tokenId, name } = params;

  await withServiceLock(slug, async () => {
    const state = await readServiceState(slug);
    const now = Date.now();
    const current = getNowServingToken(state);

    switch (action) {
      case "call_next": {
        if (current) {
          current.status = "completed";
          current.completedAt = now;
        }
        const waiting = getWaitingQueue(state);
        const next = waiting[0];
        if (!next) {
          state.nowServingTokenId = null;
          await writeServiceState(slug, state);
          if (!current) {
            throw new StoreError(
              "No waiting tokens in this queue.",
              400,
              "QUEUE_EMPTY"
            );
          }
          return;
        }
        next.status = "called";
        next.calledAt = now;
        state.nowServingTokenId = next.id;
        break;
      }

      case "complete": {
        const target = tokenId
          ? state.tokens.find((t) => t.id === tokenId)
          : current;
        if (!target) {
          throw new StoreError(
            "No active token to mark completed.",
            400,
            "NO_ACTIVE_TOKEN"
          );
        }
        target.status = "completed";
        target.completedAt = now;
        if (state.nowServingTokenId === target.id) {
          state.nowServingTokenId = null;
        }
        break;
      }

      case "skip": {
        const target = tokenId
          ? state.tokens.find((t) => t.id === tokenId)
          : current;
        if (!target) {
          throw new StoreError(
            "No token selected to skip.",
            400,
            "NO_ACTIVE_TOKEN"
          );
        }
        target.status = "skipped";
        if (state.nowServingTokenId === target.id) {
          state.nowServingTokenId = null;
        }
        break;
      }

      case "recall": {
        const target = tokenId
          ? state.tokens.find((t) => t.id === tokenId)
          : current;
        if (!target) {
          throw new StoreError(
            "No token available to recall.",
            400,
            "NO_ACTIVE_TOKEN"
          );
        }
        if (target.status === "skipped") {
          if (current && current.id !== target.id) {
            current.status = "completed";
            current.completedAt = now;
          }
          target.status = "called";
          target.calledAt = target.calledAt ?? now;
          state.nowServingTokenId = target.id;
        }
        target.recalledAt = now;
        break;
      }

      case "toggle_pause": {
        state.paused = !state.paused;
        break;
      }

      case "priority_token": {
        const cfg = SERVICE_MAP[slug];
        const seq = await nextAtomicSequence(slug, state);
        const token: QueueToken = {
          id: `${slug}-${seq}-${crypto.randomBytes(3).toString("hex")}`,
          serviceSlug: slug,
          sequenceNumber: seq,
          code: formatTokenCode(cfg.prefix, seq),
          name: name?.trim() || "Priority Guest",
          browserId: `staff-priority-${crypto.randomUUID()}`,
          status: "waiting",
          priority: true,
          createdAt: now,
          calledAt: null,
          completedAt: null,
          recalledAt: null,
        };
        state.tokens.push(token);
        break;
      }
    }

    await writeServiceState(slug, state);
  });

  return getStaffServiceState(slug);
}
