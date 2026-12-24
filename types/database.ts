export type PortalRole = "company_admin" | "company_staff" | "company_viewer";
export type UserStatus = "aktif" | "nonaktif" | "diundang";

export type CertStatus =
  | "AKTIF"
  | "AKAN_JATUH_TEMPO"
  | "KEDALUWARSA"
  | "DALAM_PERPANJANGAN"
  | "DIPERPANJANG"
  | "DICABUT";

export type ReminderChannel = "EMAIL" | "WHATSAPP" | "INAPP";
export type ReminderStatus = "ANTRI" | "TERKIRIM" | "GAGAL" | "DIBATALKAN" | "DILEWATI";

export type DocCategory =
  | "SERTIFIKAT"
  | "LAPORAN_PEMERIKSAAN"
  | "PO"
  | "LAMPIRAN"
  | "DIUNGGAH_CUSTOMER"
  | "LAINNYA";

export type SubmissionType = "BARU" | "PERPANJANGAN";
export type SubmissionStatus =
  | "DRAF"
  | "DIKIRIM"
  | "DITINJAU"
  | "PERLU_PERBAIKAN"
  | "DITERIMA"
  | "DITOLAK";

export type OrderStatus =
  | "DITERIMA"
  | "PENJADWALAN"
  | "PEMERIKSAAN"
  | "PENERBITAN"
  | "SELESAI"
  | "DIBATALKAN";

export type PoStatus =
  | "MENUNGGU_PO"
  | "PO_DIKIRIM"
  | "PO_DIUNGGAH"
  | "PO_TERVERIFIKASI"
  | "PO_DITOLAK"
  | "TANPA_PO";

export type PortalAccessScope = "induk_dan_anak" | "perusahaan_saja";

export type NotifType =
  | "REMINDER"
  | "SERTIFIKAT"
  | "DOKUMEN"
  | "SUBMISSION"
  | "ORDER"
  | "PESAN"
  | "SISTEM";

export type ChangeRequestStatus = "MENUNGGU" | "DISETUJUI" | "DITOLAK";

export interface AccountOfficerSummary {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
}

export interface Company {
  id: string;
  parent_company_id?: string | null;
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
  reminder_channels: ReminderChannel[];
  account_officer_id: string | null;
  account_officer?: AccountOfficerSummary | null;
  status: "aktif" | "nonaktif";
  updated_at: string;
  version: number;
}

export interface PortalUser {
  id: string;
  company_id: string;
  parent_company_id?: string | null;
  access_scope?: PortalAccessScope;
  controlled_by_parent?: boolean;
  full_name: string;
  email: string;
  phone: string | null;
  role: PortalRole;
  status: UserStatus;
  last_login_at: string | null;
  mfa_enabled?: boolean;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface RequiredDocumentSpec {
  key: string;
  label: string;
  required: boolean;
  description?: string;
}

export interface DynamicFormFieldSpec {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "textarea";
  required?: boolean;
  placeholder?: string;
  unit?: string;
  options?: string[];
}

export interface SubmissionFormSchema {
  fields?: DynamicFormFieldSpec[];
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
  required_documents: RequiredDocumentSpec[];
  submission_form_schema: SubmissionFormSchema;
  is_active: boolean;
}

/**
 * Kontrak sertifikat di portal (TANPA kolom/relasi catatan internal BKI).
 */
export interface Certificate {
  id: string;
  company_id: string;
  certificate_type_id: string;
  register_no?: string | null;
  certificate_number: string;
  object_description: string | null;
  keterangan?: string | null;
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
  source: "manual" | "import" | "portal";
  created_at: string;
  updated_at: string;
  version: number;
}

export interface CertificateDocument {
  id: string;
  company_id: string;
  certificate_id: string | null;
  submission_id: string | null;
  order_id: string | null;
  document_key?: string | null;
  category: DocCategory;
  file_path: string;
  file_name: string;
  mime: string;
  size_bytes: number;
  version_no: number;
  visible_in_portal: boolean;
  uploaded_side: "STAFF" | "PORTAL";
  created_at: string;
}

export interface PortalReminderLog {
  id: string;
  certificate_id: string;
  company_id: string;
  offset_days: number | null;
  channel: ReminderChannel;
  scheduled_at: string;
  sent_at: string | null;
  read_at: string | null;
  status: ReminderStatus;
  subject: string | null;
  rendered_body: string | null;
}

export interface Submission {
  id: string;
  number: string | null;
  company_id: string;
  certificate_type_id: string;
  type: SubmissionType;
  renewal_of_certificate_id: string | null;
  status: SubmissionStatus;
  object_description: string | null;
  location: string | null;
  preferred_date: string | null;
  field_contact_name: string | null;
  field_contact_phone: string | null;
  po_number?: string | null;
  po_date?: string | null;
  po_notes?: string | null;
  form_data: Record<string, string>;
  review_note: string | null;
  submitted_at: string | null;
  submitted_by: string | null;
  submitted_by_name?: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface Order {
  id: string;
  number: string | null;
  submission_id: string;
  company_id: string;
  certificate_type_id: string;
  status: OrderStatus;
  po_number?: string | null;
  po_date?: string | null;
  po_amount?: string | null;
  po_status?: PoStatus;
  po_verified_at?: string | null;
  po_verified_by?: string | null;
  po_notes?: string | null;
  po_document_id?: string | null;
  assigned_surveyor_name: string | null;
  account_officer_id: string | null;
  scheduled_at: string | null;
  resulting_certificate_id: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export interface OrderStatusHistoryEntry {
  id: number;
  order_id: string;
  from_status: OrderStatus | null;
  to_status: OrderStatus;
  note: string | null;
  visible_in_portal: boolean;
  changed_at: string;
}

export interface PortalNotification {
  id: string;
  audience: "PORTAL";
  company_id: string;
  user_id: string;
  type: NotifType;
  title: string;
  body: string | null;
  link: string | null;
  entity: string | null;
  entity_id: string | null;
  created_at: string;
  read_at: string | null;
}

export interface CompanyChangeRequest {
  id: string;
  company_id: string;
  requested_by: string;
  changes: Record<string, string>;
  status: ChangeRequestStatus;
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface SecurityActivityEntry {
  id: string;
  action: string;
  detail: string;
  at: string;
}

export type RealtimeConnectionState = "live" | "reconnecting" | "offline";
