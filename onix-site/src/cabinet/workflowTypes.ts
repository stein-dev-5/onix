export type VerificationStatus = 'draft' | 'unverified' | 'pending' | 'approved' | 'rejected';
export const verificationLabels: Record<VerificationStatus, string> = {
  draft: 'Нужна ИИ-проверка',
  unverified: 'Не подтверждён',
  pending: 'Документы на проверке',
  approved: 'Подтверждён',
  rejected: 'Нужны исправления',
};
export interface VerificationDocument {
  id: string;
  userId: string;
  filename: string;
  mime: string;
  size: number;
  createdAt: number;
}
export interface Finance {
  earned: number;
  reserved: number;
  paid: number;
  available: number;
  debt: number;
}
export interface Payout {
  id: string;
  operatorId: string;
  name: string;
  requestKey: string;
  amount: number;
  phone: string;
  bank: string;
  recipient: string;
  status: 'pending' | 'paid' | 'rejected';
  note: string;
  paymentReference: string;
  createdAt: number;
  processedAt?: number;
}
export const payoutLabels = { pending: 'В обработке', paid: 'Выплачено', rejected: 'Отклонено' };
export interface FinanceInfo {
  finance: Finance;
  payouts: Payout[];
  fees: {
    calls: number;
    chat: number;
  };
}
export interface Chat {
  id: string;
  clientId: string;
  clientName: string;
  operatorId: string;
  operatorName: string;
  status: 'open' | 'closed';
  pricePerMessage: number;
  feePercent: number;
  total: number;
  operatorShare: number;
  unread: number;
  createdAt: number;
  updatedAt: number;
}
export interface ChatMessage {
  id: string;
  chatId: string;
  senderId: string;
  requestKey: string;
  body: string;
  characters: number;
  units: number;
  cost: number;
  refunded: boolean;
  createdAt: number;
  sequence: number;
}
export interface ChatQuote {
  characters: number;
  units: number;
  cost: number;
}
export interface SupportTicket {
  id: string;
  userId: string;
  name: string;
  subject: string;
  kind: 'general' | 'billing' | 'technical' | 'account_deletion';
  status: 'open' | 'waiting_user' | 'closed';
  createdAt: number;
  updatedAt: number;
}
export interface SupportMessage {
  id: string;
  senderId: string;
  senderName: string;
  role: string;
  body: string;
  createdAt: number;
}
export interface TicketInfo {
  ticket: SupportTicket;
  messages: SupportMessage[];
}
export const ticketLabels = { open: 'Открыто', waiting_user: 'Ответ поддержки', closed: 'Закрыто' };
