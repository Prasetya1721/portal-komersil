import type {
  CertStatus,
  Certificate,
  CertificateDocument,
  CertificateType,
  Company,
  CompanyChangeRequest,
  Order,
  OrderStatusHistoryEntry,
  PortalNotification,
  PortalReminderLog,
  PortalUser,
  SecurityActivityEntry,
  Submission,
} from "@/types/database";
import { diffDaysFromWib } from "@/lib/utils";

export interface DemoAccountCredential {
  email: string;
  password: string;
  userId: string;
  companyId: string;
  label: string;
}

export interface LocalDatabaseSnapshot {
  companies: Company[];
  users: PortalUser[];
  certificateTypes: CertificateType[];
  certificates: Certificate[];
  documents: CertificateDocument[];
  reminders: PortalReminderLog[];
  submissions: Submission[];
  orders: Order[];
  orderHistory: OrderStatusHistoryEntry[];
  notifications: PortalNotification[];
  changeRequests: CompanyChangeRequest[];
  securityLogs: Record<string, SecurityActivityEntry[]>;
  passwords: Record<string, string>;
  invitations: Array<{
    token: string;
    email: string;
    company_id: string;
    full_name: string;
    role: PortalUser["role"];
    expires_at: string;
    accepted_at: string | null;
  }>;
}

/**
 * Kosong — seluruh data & akun berasal dari database produksi (Supabase / Bridge DB BKI).
 */
export const DEMO_ACCOUNTS: DemoAccountCredential[] = [];

/**
 * Fungsi murni untuk menghitung status sertifikat berdasarkan tanggal berlaku & ambang batas (WIB).
 */
export function computeExpectedCertStatus(
  cert: Pick<
    Certificate,
    "valid_until" | "revoked_at" | "superseded_by_id" | "renewal_in_progress"
  >,
  thresholdDays: number,
  todayWib: string
): CertStatus {
  if (cert.revoked_at) return "DICABUT";
  if (cert.superseded_by_id) return "DIPERPANJANG";
  if (cert.renewal_in_progress) return "DALAM_PERPANJANGAN";
  const daysLeft = diffDaysFromWib(cert.valid_until, todayWib);
  if (daysLeft < 0) return "KEDALUWARSA";
  if (daysLeft <= thresholdDays) return "AKAN_JATUH_TEMPO";
  return "AKTIF";
}

export function buildInitialSeedSnapshot(_todayWib: string): LocalDatabaseSnapshot {
  void _todayWib;
  return {
    companies: [],
    users: [],
    certificateTypes: [],
    certificates: [],
    documents: [],
    reminders: [],
    submissions: [],
    orders: [],
    orderHistory: [],
    notifications: [],
    changeRequests: [],
    securityLogs: {},
    passwords: {},
    invitations: [],
  };
}
