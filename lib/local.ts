export type SubmissionStatus =
  | "DRAFT"
  | "DIKIRIM"
  | "SEDANG_DITINJAU"
  | "PERLU_PERBAIKAN"
  | "DITERIMA"
  | "DITOLAK";

export interface Submission {
  id: string;
  certId: string | null;
  certNumber: string | null;
  type: string;
  requestType: "BARU" | "PERPANJANGAN";
  object: string;
  location: string;
  contact: string;
  schedule: string;
  notes: string;
  files: string[];
  status: SubmissionStatus;
  createdAt: string;
}

export interface OrderEvent {
  status: string;
  at: string;
}

export interface Order {
  id: string;
  number: string;
  submissionId: string;
  type: string;
  object: string;
  status: string;
  schedule: string;
  officer: string;
  history: OrderEvent[];
}

interface LocalState {
  submissions: Submission[];
  orders: Order[];
  readNotif: string[];
}

const KEY = "bki-portal-v1";

const SEED_ORDERS: Order[] = [
  {
    id: "order-1",
    number: "ORD-2026-00018",
    submissionId: "SUB-2026-00007",
    type: "K3",
    object: "Instalasi Listrik Gedung A",
    status: "PEMERIKSAAN",
    schedule: "2026-03-12",
    officer: "Dwi Hartono",
    history: [
      { status: "DITERIMA", at: "2026-02-20T08:00:00Z" },
      { status: "PENJADWALAN", at: "2026-02-24T10:00:00Z" },
      { status: "PEMERIKSAAN", at: "2026-03-12T08:00:00Z" },
    ],
  },
  {
    id: "order-2",
    number: "ORD-2026-00009",
    submissionId: "SUB-2026-00003",
    type: "Penangkal Petir",
    object: "Penangkal Petir Gedung B",
    status: "PENERBITAN_SERTIFIKAT",
    schedule: "2026-02-04",
    officer: "Rina Wijaya",
    history: [
      { status: "DITERIMA", at: "2026-01-25T08:00:00Z" },
      { status: "PENJADWALAN", at: "2026-01-28T10:00:00Z" },
      { status: "PEMERIKSAAN", at: "2026-02-04T08:00:00Z" },
      { status: "PENERBITAN_SERTIFIKAT", at: "2026-02-10T08:00:00Z" },
    ],
  },
];

function empty(): LocalState {
  return { submissions: [], orders: [...SEED_ORDERS], readNotif: [] };
}
export function loadLocal(): LocalState {
  if (typeof window === "undefined") return empty();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return empty();
    return JSON.parse(raw) as LocalState;
  } catch {
    return empty();
  }
}

export function saveLocal(state: LocalState) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function resetLocal() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
