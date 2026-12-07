export type Role = 'praktikan' | 'asprak' | 'aslab';
export type SessionStatus = 'belum_dibuka' | 'dibuka' | 'ditutup';
export type PermissionStatus = 'menunggu' | 'disetujui' | 'ditolak';
export type FineStatus = 'pending' | 'paid' | 'failed' | 'dibatalkan';
export type PaymentStatus = 'pending' | 'success' | 'failed';
export type AppUser = { uid: string; name: string; email: string; role: Role; classId: string | null };
export type ClassDoc = { id: string; name: string };
export type Schedule = {
  id: string;
  classId: string;
  course: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room: string;
  labId?: string;
};
export type Session = {
  id: string;
  classId: string;
  scheduleId: string | null;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  status: SessionStatus;
  openedAt: Date | null;
  closedAt: Date | null;
  labId?: string;
  asprakName?: string;
};
export type Attendance = {
  uid: string;
  name: string;
  classId: string;
  attendedAt: Date | null;
  verificationMethod?: 'geolocation' | 'manual';
  distanceMeters?: number;
  validatedAt?: Date | null;
  onTime?: boolean;
  lateMinutes?: number;
};
export type SentimentLabel = 'positif' | 'netral' | 'negatif';
export type AiStatus = 'predicted' | 'unknown_vocabulary' | 'empty_input' | 'gagal';
export type AiResult = { status: AiStatus; label: SentimentLabel | null; model: string; experimental: boolean };
export type PermissionRequest = {
  id: string;
  uid: string;
  name: string;
  classId: string;
  sessionId: string;
  sessionTitle: string;
  reason: string;
  status: PermissionStatus;
  aiResult: AiResult;
  decidedBy: string | null;
  decidedAt: Date | null;
  createdAt: Date | null;
};

export type Laboratory = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  active: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
  mataKuliah?: string;
  gracePeriodMinutes?: number | null;
  lateFineAmount?: number | null;
};

export type PushTokenDoc = {
  token: string;
  platform: 'android' | 'ios' | 'web';
  updatedAt: Date | null;
};

export type Fine = {
  id: string;
  uid: string;
  name: string;
  sessionId: string;
  sessionTitle: string;
  attendancePath?: string;
  amount: number;
  status: FineStatus;
  canceledReason: string | null;
  createdAt: Date | null;
  updatedAt?: Date | null;
};

export type Payment = {
  id: string;
  fineId: string;
  uid: string;
  orderId: string;
  amount: number;
  status: PaymentStatus;
  paymentType: string | null;
  transactionTime: Date | null;
  redirectUrl?: string | null;
  createdAt: Date | null;
};
