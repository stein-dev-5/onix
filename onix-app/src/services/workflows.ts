import { http, saveToken } from './http';
import { uploadFile } from './upload';
import type { User, OperatorUser } from '../types';
import type {
  Chat,
  ChatMessage,
  ChatQuote,
  FinanceInfo,
  Payout,
  SupportTicket,
  TicketInfo,
  VerificationDocument,
} from '../workflowTypes';
export const workflows = {
  verification: () =>
    http<{
      user: OperatorUser;
      documents: VerificationDocument[];
    }>('GET', '/me/verification'),
  removeDocument: (id: string) =>
    http<{
      user: OperatorUser;
      documents: VerificationDocument[];
    }>('DELETE', `/me/verification/documents/${id}`),
  checkMaterials: () => http<{ user: OperatorUser }>('POST', '/me/verification/materials'),
  submitVerification: () =>
    http<{
      user: OperatorUser;
      documents: VerificationDocument[];
    }>('POST', '/me/verification/submit'),
  uploadDocument: (uri: string, name: string, type: string) => {
    return uploadFile<{
      user: OperatorUser;
      documents: VerificationDocument[];
    }>('/me/verification/documents', uri, name, type);
  },
  contactModes: (
    acceptsCalls: boolean,
    acceptsChat: boolean,
    pricePerMessage: number,
    pricePerMinute?: number,
  ) =>
    http<OperatorUser>('PUT', '/me/contact-modes', {
      acceptsCalls,
      acceptsChat,
      pricePerMessage,
      pricePerMinute,
    }),
  finance: () => http<FinanceInfo>('GET', '/me/finance'),
  payout: (data: { requestKey: string; amount: number; phone: string; bank: string; recipient: string }) =>
    http<Payout>('POST', '/me/payouts', data),
  chats: () => http<Chat[]>('GET', '/chats'),
  createChat: (operatorId: string) => http<Chat>('POST', '/chats', { operatorId }),
  chat: (id: string) => http<Chat>('GET', `/chats/${id}`),
  messages: (id: string, before = 0) =>
    http<ChatMessage[]>('GET', `/chats/${id}/messages${before ? `?before=${before}` : ''}`),
  quote: (id: string, text: string) => http<ChatQuote>('POST', `/chats/${id}/quote`, { text }),
  send: (id: string, text: string, requestKey: string) =>
    http<{
      message: ChatMessage;
      chat: Chat;
    }>('POST', `/chats/${id}/messages`, { text, requestKey }),
  read: (id: string, sequence: number) => http<void>('POST', `/chats/${id}/read`, { sequence }),
  closeChat: (id: string) => http<Chat>('POST', `/chats/${id}/close`),
  tickets: () => http<SupportTicket[]>('GET', '/support'),
  ticket: (id: string) => http<TicketInfo>('GET', `/support/${id}`),
  createTicket: (subject: string, kind: string, body: string) =>
    http<{
      id: string;
    }>('POST', '/support', { subject, kind, body }),
  reply: (id: string, body: string) => http<TicketInfo>('POST', `/support/${id}/messages`, { body }),
  reset: (email: string) =>
    http<{
      message: string;
    }>('POST', '/auth/password-reset', { email }),
  changePassword: async (currentPassword: string, newPassword: string) => {
    const r = await http<{
      token: string;
      user: User;
    }>('POST', '/me/password', { currentPassword, newPassword });
    await saveToken(r.token);
    return r.user;
  },
  revokeSessions: () => http<void>('POST', '/me/sessions/revoke'),
};
