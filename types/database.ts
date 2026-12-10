export type CertStatus =
  | "AKTIF"
  | "AKAN_JATUH_TEMPO"
  | "KEDALUWARSA"
  | "DALAM_PERPANJANGAN"
  | "DIPERPANJANG"
  | "DICABUT";

export type PortalRole = "company_admin" | "company_staff" | "company_viewer";

export interface Company {
  id: string;
  code: string | null;
  name: string;
  npwp: string | null;
  address: string | null;
  city: string | null;
  province: string | null;
  industry: string | null;
  pic_name: string | null;
  pic_title: string | null;
  pic_email: string | null;
  pic_whatsapp: string | null;
  backup_pic_name: string | null;
  backup_pic_email: string | null;
  backup_pic_whatsapp: string | null;
  extra_reminder_emails: string[];
  reminder_channels: string[];
  account_officer_id: string | null;
  status: string;
  version: number;
  deleted_at: string | null;
}

export interface PortalUser {
  id: string;
  company_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: PortalRole;
  status: string;
}

export interface CertificateType {
  id: string;
  code: string;
  name: string;
  category: string | null;
  description: string | null;
  default_validity_months: number | null;
  has_periodic_inspection: boolean;
  inspection_interval_months: number | null;
  expiring_threshold_days: number;
  required_documents: { key: string; label: string; required: boolean }[];
  is_active: boolean;
}

export interface Certificate {
  id: string;
  company_id: string;
  certificate_type_id: string;
  certificate_number: string;
  object_description: string | null;
  location: string | null;
  issue_date: string;
  valid_until: string;
  next_inspection_date: string | null;
  status: CertStatus;
  renewed_from_id: string | null;
  superseded_by_id: string | null;
  renewal_in_progress: boolean;
  revoked_at: string | null;
  revoked_reason: string | null;
  account_officer_id: string | null;
  reminder_paused_until: string | null;
  pause_reason: string | null;
  source: string;
  created_at: string;
  updated_at: string;
  version: number;
  deleted_at: string | null;
  certificate_types?: CertificateType;
}

export interface CertDocument {
  id: string;
  company_id: string;
  certificate_id: string | null;
  submission_id: string | null;
  order_id: string | null;
  category: string;
  file_path: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  visible_in_portal: boolean;
  uploaded_side: string;
  created_at: string;
  deleted_at: string | null;
}

export interface Notification {
  id: string;
  audience: string;
  company_id: string | null;
  user_id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  entity: string | null;
  entity_id: string | null;
  created_at: string;
  read_at: string | null;
}
