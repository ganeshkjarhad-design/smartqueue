import type { ServiceConfig, ServiceSlug } from "./types";

export const SERVICES: ServiceConfig[] = [
  {
    slug: "hospital-opd",
    name: "Hospital OPD",
    shortName: "Hospital",
    prefix: "H",
    avgServiceMinutes: 6,
    description:
      "Outpatient consultation desk, triage intake, and diagnostic referrals.",
    location: "Wing A · Ground Floor",
    accentHex: "#22d3ee",
  },
  {
    slug: "bank",
    name: "City Bank",
    shortName: "Bank",
    prefix: "B",
    avgServiceMinutes: 4,
    description:
      "Teller windows for deposits, demand drafts, KYC, and account help.",
    location: "Main Hall · Counters 1–4",
    accentHex: "#a855f7",
  },
  {
    slug: "college-office",
    name: "College Office",
    shortName: "College",
    prefix: "C",
    avgServiceMinutes: 5,
    description:
      "Student admissions, transcripts, fee receipts, and bonafide letters.",
    location: "Admin Block · Room 102",
    accentHex: "#ec4899",
  },
];

export const SERVICE_MAP: Record<ServiceSlug, ServiceConfig> = {
  "hospital-opd": SERVICES[0],
  bank: SERVICES[1],
  "college-office": SERVICES[2],
};

export function isValidServiceSlug(slug: string): slug is ServiceSlug {
  return slug === "hospital-opd" || slug === "bank" || slug === "college-office";
}

export function formatTokenCode(prefix: string, sequenceNumber: number): string {
  return `${prefix}-${String(sequenceNumber).padStart(3, "0")}`;
}
