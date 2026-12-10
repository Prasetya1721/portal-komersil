export type Role = "admin" | "staff" | "viewer";

export interface Cert {
  id: string;
  companyId: string;
  type: string;
  number: string;
  object: string | null;
  location: string | null;
  issueDate: string;
  validUntil: string;
  status: string;
  daysLeft: number;
  source: string;
}

export interface Doc {
  id: string;
  certId: string | null;
  fileName: string;
  mime: string;
  size: number;
  visible: boolean;
  createdAt: string;
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  createdAt: string;
  readAt: string | null;
}

export interface User {
  id: string;
  companyId: string;
  fullName: string;
  email: string;
  role: Role;
}

export interface Company {
  id: string;
  name: string;
  address: string | null;
  businessField: string | null;
  picName: string | null;
  picBackupName: string | null;
  picEmail: string | null;
  picWhatsapp: string | null;
  accountOfficer: string | null;
  accountOfficerEmail: string | null;
  accountOfficerPhone: string | null;
}

const SEED_USER: User = {
  id: "u-1",
  companyId: "c-1",
  fullName: "Budi Santoso",
  email: "budi@contoh.com",
  role: "admin",
};

const SEED_COMPANY: Company = {
  id: "c-1",
  name: "PT Contoh Sejahtera",
  address: "Jl. Merdeka No. 10, Jakarta",
  businessField: "Manufaktur",
  picName: "Budi Santoso",
  picBackupName: "Siti Aminah",
  picEmail: "budi@contoh.com",
  picWhatsapp: "08123456789",
  accountOfficer: "Dwi Hartono",
  accountOfficerEmail: "dwi.hartono@bki.co.id",
  accountOfficerPhone: "08129876543",
};

const SEED_CERTS: Cert[] = [
  {
    id: "cert-1",
    companyId: "c-1",
    type: "K3",
    number: "K3-2025-00123",
    object: "Instalasi Listrik Gedung A",
    location: "Jakarta",
    issueDate: "2025-01-15",
    validUntil: "2026-01-15",
    status: "KEDALUWARSA",
    daysLeft: -5,
    source: "import",
  },
  {
    id: "cert-2",
    companyId: "c-1",
    type: "Penangkal Petir",
    number: "PP-2026-00045",
    object: "Penangkal Petir Gedung B",
    location: "Jakarta",
    issueDate: "2026-02-01",
    validUntil: "2027-02-01",
    status: "AKAN_JATUH_TEMPO",
    daysLeft: 45,
    source: "import",
  },
  {
    id: "cert-3",
    companyId: "c-1",
    type: "K3",
    number: "K3-2024-00099",
    object: "Alat Pemadam Kebakaran",
    location: "Gudang 1",
    issueDate: "2024-03-10",
    validUntil: "2027-03-10",
    status: "AKTIF",
    daysLeft: 300,
    source: "import",
  },
];

const SEED_DOCS: Doc[] = [
  {
    id: "doc-1",
    certId: "cert-1",
    fileName: "Sertifikat_K3_2025.pdf",
    mime: "application/pdf",
    size: 245760,
    visible: true,
    createdAt: "2025-01-20T08:00:00Z",
  },
  {
    id: "doc-2",
    certId: "cert-2",
    fileName: "Laporan_Pemeriksaan_PP.pdf",
    mime: "application/pdf",
    size: 312480,
    visible: true,
    createdAt: "2026-02-05T09:30:00Z",
  },
];

const SEED_NOTIFICATIONS: Notification[] = [
  {
    id: "notif-1",
    type: "reminder",
    title: "Sertifikat akan jatuh tempo",
    body: "K3-2025-00123 berlaku sampai 15 Jan 2026. Ajukan perpanjangan.",
    link: "/sertifikat/cert-1",
    createdAt: "2025-12-16T08:00:00Z",
    readAt: null,
  },
  {
    id: "notif-2",
    type: "reminder",
    title: "Pengingat H-30",
    body: "Penangkal Petir PP-2026-00045 jatuh tempo dalam 30 hari.",
    link: "/sertifikat/cert-2",
    createdAt: "2026-01-02T08:00:00Z",
    readAt: null,
  },
  {
    id: "notif-3",
    type: "document",
    title: "Dokumen baru tersedia",
    body: "Laporan_Pemeriksaan_PP.pdf telah ditampilkan di portal.",
    link: "/dokumen",
    createdAt: "2026-02-05T09:30:00Z",
    readAt: "2026-02-06T10:00:00Z",
  },
  {
    id: "notif-4",
    type: "status",
    title: "Status sertifikat diperbarui",
    body: "K3-2025-00123 berstatus Kedaluwarsa.",
    link: "/sertifikat/cert-1",
    createdAt: "2026-01-16T08:00:00Z",
    readAt: "2026-01-17T08:00:00Z",
  },
];

let db = {
  user: SEED_USER,
  company: SEED_COMPANY,
  certs: [...SEED_CERTS],
  docs: [...SEED_DOCS],
  notifications: [...SEED_NOTIFICATIONS],
};

export function getUser() {
  return db.user;
}

export function getCompany() {
  return db.company;
}

export function listCerts() {
  return [...db.certs].sort(
    (a, b) => new Date(a.validUntil).getTime() - new Date(b.validUntil).getTime()
  );
}

export function getCert(id: string) {
  return db.certs.find((c) => c.id === id) ?? null;
}

export function listDocs() {
  return [...db.docs].filter((d) => d.visible);
}

export function listNotifications() {
  return [...db.notifications].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

export function save() {
  // no-op; data stays in memory for this session
}

export function reset() {
  db = {
    user: SEED_USER,
    company: SEED_COMPANY,
    certs: [...SEED_CERTS],
    docs: [...SEED_DOCS],
    notifications: [...SEED_NOTIFICATIONS],
  };
}
