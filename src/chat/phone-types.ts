export type PhoneExchange = {
  id: number;
  contactKey: string;
  outgoing: string;
  incoming: string;
  narrativeTime: string | null;
  isRead: number;
};
export type PhoneContact = {
  key: string;
  name: string;
  kind: "main" | "secondary";
  actorId?: number;
  archived?: number;
};
