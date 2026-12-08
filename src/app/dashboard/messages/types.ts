export type MessageRole = "admin" | "internal" | "external";

export interface MessageParticipant {
  id: number;
  name: string;
  email: string;
  role: MessageRole;
  profilePhotoUrl: string | null;
}

export interface ContactUser extends MessageParticipant {
  businessNames: string[];
}

export interface MessageItem {
  id: number;
  senderId: number;
  recipientId: number;
  content: string;
  timestamp: string;
  read: boolean;
  replyToMessageId: number | null;
  sender: MessageParticipant;
  recipient: MessageParticipant;
}

export interface MassMessageItem {
  id: number;
  adminId: number;
  adminName: string;
  content: string;
  targetLocationIds: number[] | null;
  targetDemographicIds: number[] | null;
  timestamp: string;
}

export type BroadcastAudience = "all_members" | "filtered_members" | "team";

export interface BroadcastPreview {
  totalRecipients: number;
  emailableRecipients: number;
  optedOutCount: number;
  sample: {
    id: number;
    name: string;
    email: string;
    businessName: string | null;
    isOptedOut: boolean;
  }[];
}
