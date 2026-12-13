/** Persistence contract for live trading: the audit log and the kill switch. */
import type { RiskResult } from "./risk";

export type AuditAction = "preview" | "place" | "cancel" | "reject" | "kill_switch";
export type AuditStatus = "ok" | "pending" | "rejected" | "error";

export interface AuditEntry {
  userId: string;
  action: AuditAction;
  status: AuditStatus;
  request?: unknown;
  brokerResponse?: unknown;
  risk?: RiskResult | null;
  orderId?: string | null;
  /** Confirmation-token nonce; unique, so a token is used at most once. */
  confirmNonce?: string | null;
  message?: string | null;
}

export interface AuditRow extends AuditEntry {
  id: number;
  at: string;
}

export interface KillSwitchState {
  engaged: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  reason: string | null;
}

/** Thrown when a confirmation nonce has already been claimed. */
export class NonceUsedError extends Error {
  constructor() {
    super("This confirmation was already used");
  }
}

export interface LiveStore {
  /** Inserts an audit row and returns its id. Throws on any failure (callers fail closed). */
  insertAudit(e: AuditEntry): Promise<number>;
  /** Records the outcome on an existing row. */
  updateAudit(id: number, patch: Pick<AuditEntry, "status"> & Partial<Pick<AuditEntry, "brokerResponse" | "orderId" | "message">>): Promise<void>;
  /** Live orders sent (or being sent) since the given instant. */
  countPlacedSince(userId: string, since: Date): Promise<number>;
  getKillSwitch(): Promise<KillSwitchState>;
  setKillSwitch(engaged: boolean, by: string, reason: string | null): Promise<KillSwitchState>;
  recentAudit(userId: string, limit: number): Promise<AuditRow[]>;
}
