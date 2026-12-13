export type AccessInvite = {
  id: string;
  code: string;
  maxUses: number;
  usedCount: number;
  expiresAt: string | null;
  createdAt: string;
  usable: boolean;
};

export type AccessUser = {
  id: string;
  email: string;
  name: string;
  role: "owner" | "member";
  status: "pending" | "active" | "disabled";
  applyReason: string | null;
  dailyAiQuota: number;
  createdAt: string;
};

export type AccessApiKey = {
  id: string;
  name: string;
  keyPrefix: string;
  scope: "read_only" | "read_write_draft";
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export type AccessOverview = {
  invites: AccessInvite[];
  users: AccessUser[];
  apiKeys: AccessApiKey[];
};
