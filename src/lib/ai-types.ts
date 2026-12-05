export type ChatCitation = {
  noteId: string;
  title: string;
  slug: string;
};

export type QuotaSnapshot = {
  limit: number | null;
  used: number;
  remaining: number | null;
};

export type ChatSessionSummary = {
  id: string;
  title: string;
  updatedAt: string;
};

export type ChatMessageView = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations: ChatCitation[];
  createdAt: string;
};
