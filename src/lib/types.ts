export type ServiceSlug = "hospital-opd" | "bank" | "college-office";

export type TokenStatus =
  | "waiting"
  | "called"
  | "completed"
  | "skipped"
  | "cancelled";

export type StorageMode = "redis" | "memory";

export interface ServiceConfig {
  slug: ServiceSlug;
  name: string;
  shortName: string;
  prefix: string;
  avgServiceMinutes: number;
  description: string;
  location: string;
  accentHex: string;
}

export interface QueueToken {
  id: string;
  serviceSlug: ServiceSlug;
  sequenceNumber: number;
  code: string;
  name: string;
  browserId: string;
  status: TokenStatus;
  priority: boolean;
  createdAt: number;
  calledAt: number | null;
  completedAt: number | null;
  recalledAt: number | null;
}

export type PublicQueueToken = Omit<QueueToken, "browserId">;

export interface ServicePublicSummary {
  slug: ServiceSlug;
  name: string;
  shortName: string;
  prefix: string;
  avgServiceMinutes: number;
  description: string;
  location: string;
  accentHex: string;
  paused: boolean;
  nowServingCode: string;
  nowServingSequence: number;
  waitingCount: number;
  estimatedWaitMinutes: number;
  servedToday: number;
  avgWaitMinutes: number;
}

export interface ServiceDisplayData {
  service: ServicePublicSummary;
  nowServingToken: PublicQueueToken | null;
  nextUpTokens: PublicQueueToken[];
  recentCalled: PublicQueueToken[];
  storageMode: StorageMode;
}

export interface TokenStatusResponse {
  token: PublicQueueToken;
  service: ServicePublicSummary;
  peopleAhead: number;
  estimatedWaitMinutes: number;
  nowServingCode: string;
  nowServingSequence: number;
  storageMode: StorageMode;
}

export interface StaffServiceResponse {
  service: ServicePublicSummary;
  nowServingToken: PublicQueueToken | null;
  waitingQueue: PublicQueueToken[];
  recentHistory: PublicQueueToken[];
  analytics: {
    servedToday: number;
    avgWaitMinutes: number;
    waitingCount: number;
    skippedToday: number;
    completedToday: number;
  };
  storageMode: StorageMode;
}
