export type Role = 'client' | 'operator' | 'admin';

export type Gender = 'male' | 'female' | 'other';

export type CategoryId = 'psychology' | 'plumbing' | 'electrics' | 'repair' | 'law' | 'coaching';

export interface Category {
  id: CategoryId;
  title: string;
  icon: string; // Ionicons name
}

interface BaseUser {
  id: string;
  role: Role;
  email: string;
  name: string;
  avatarUri?: string;
  age?: number;
  gender?: Gender;
  about?: string;
  createdAt: number;
}

export interface ClientUser extends BaseUser {
  role: 'client';
  /** Balance in kopecks. */
  balance: number;
}

export interface OperatorUser extends BaseUser {
  role: 'operator';
  verificationStatus?: 'draft'|'pending'|'approved'|'rejected';
  verificationNote?: string;
  acceptsCalls?: boolean;
  acceptsChat?: boolean;
  pricePerMessage?: number;

  category: CategoryId;
  education?: string;
  experienceYears?: number;
  online: boolean;
  /** Price per minute in kopecks. */
  pricePerMinute: number;
  rating: number;
  reviewsCount: number;
  /** Operator share of all billed minutes, kopecks. Only in the operator's own profile. */
  earned?: number;
  /** In a call right now. */
  busy?: boolean;
  /** In the viewing client's favorites. */
  favorite?: boolean;
}

export interface Review {
  id: string;
  authorName: string;
  rating: number;
  comment?: string;
  createdAt: number;
}

/** Support staff; uses the web admin panel, not the mobile app. */
export interface AdminUser extends BaseUser {
  role: 'admin';
}

export type User = ClientUser | OperatorUser | AdminUser;

export type TransactionType = 'topup' | 'call' | 'refund' | 'payout';

export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
  /** Signed amount in kopecks: positive = credit, negative = debit. */
  amount: number;
  title: string;
  createdAt: number;
}

export type CallKind = 'audio' | 'video';

export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed' | 'canceled';

export interface CallSession {
  id: string;
  channel: string;
  clientId: string;
  clientName: string;
  clientAvatarUri?: string;
  operatorId: string;
  operatorName: string;
  operatorAvatarUri?: string;
  kind: CallKind;
  status: CallStatus;
  pricePerMinute: number;
  /** Seconds of talk already paid for (billing is per second). */
  billedSeconds: number;
  feePercent?: number;
  /** Total charged to the client, kopecks. */
  total: number;
  /** Operator's part of the total after platform fee, kopecks. */
  operatorShare: number;
  endReason?: string;
  /** The client already left a review for this call. */
  reviewed: boolean;
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
}

/** ICE servers for a WebRTC call. Offer, answer and candidates travel over the socket. */
export interface ICEServer {
  urls: string;
  username?: string;
  credential?: string;
}

export interface Join {
  callId: string;
  iceServers: ICEServer[];
}

export interface Lesson {
  id: string;
  title: string;
  author: string;
  category: CategoryId;
  durationMin: number;
  videoUrl: string;
  cover: [string, string];
  description: string;
}
