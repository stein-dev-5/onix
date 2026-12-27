export type Role = 'client' | 'operator' | 'admin';
export type Gender = 'male' | 'female' | 'other';
export type CategoryId = 'psychology' | 'plumbing' | 'electrics' | 'repair' | 'law' | 'coaching';
export interface Category {
  id: CategoryId;
  title: string;
  icon: string;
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
  balance: number;
}
export interface OperatorUser extends BaseUser {
  role: 'operator';
  voiceUri?: string;
  verificationStatus?: 'draft' | 'pending' | 'approved' | 'rejected';
  verificationNote?: string;
  acceptsCalls?: boolean;
  acceptsChat?: boolean;
  pricePerMessage?: number;
  category: CategoryId;
  education?: string;
  experienceYears?: number;
  online: boolean;
  pricePerMinute: number;
  rating: number;
  reviewsCount: number;
  earned?: number;
  busy?: boolean;
  favorite?: boolean;
}
export interface Review {
  id: string;
  authorName: string;
  rating: number;
  comment?: string;
  createdAt: number;
}
export interface AdminUser extends BaseUser {
  role: 'admin';
}
export type User = ClientUser | OperatorUser | AdminUser;
export type TransactionType = 'topup' | 'call' | 'refund' | 'payout';
export interface Transaction {
  id: string;
  userId: string;
  type: TransactionType;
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
  billedSeconds: number;
  feePercent?: number;
  total: number;
  operatorShare: number;
  endReason?: string;
  reviewed: boolean;
  createdAt: number;
  startedAt?: number;
  endedAt?: number;
}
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
