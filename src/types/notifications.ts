export type NotificationEventType =
  | 'session_opened'
  | 'session_closed'
  | 'schedule_changed'
  | 'permission_decided'
  | 'fine.created'
  | 'payment.success'
  | 'payment.failed'
  | 'registration_requested';

export interface NotificationPayload {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushTokenRegistration {
  uid: string;
  token: string;
  deviceId: string;
  platform: 'android' | 'ios' | 'web';
}

export interface NotificationEvent {
  type: NotificationEventType;
  targetUids: string[];
  payload: NotificationPayload;
}
