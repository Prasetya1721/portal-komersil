const MAP: Record<string, { label: string; cls: string }> = {
  AKTIF: { label: "Aktif", cls: "bg-green-50 text-green-700 border-green-200" },
  AKAN_JATUH_TEMPO: { label: "Akan Jatuh Tempo", cls: "bg-yellow-50 text-yellow-800 border-yellow-200" },
  KEDALUWARSA: { label: "Kedaluwarsa", cls: "bg-red-50 text-red-700 border-red-200" },
  DALAM_PERPANJANGAN: { label: "Dalam Perpanjangan", cls: "bg-blue-50 text-blue-700 border-blue-200" },
  DIPERPANJANG: { label: "Diperpanjang", cls: "bg-gray-100 text-gray-600 border-gray-200" },
  DICABUT: { label: "Dicabut", cls: "bg-gray-100 text-gray-600 border-gray-200" },
};

export function StatusBadge({ status }: { status: string }) {
  const m = MAP[status] ?? MAP.DICABUT;
  const icon = status === "AKTIF" ? "●" : status === "KEDALUWARSA" ? "⛔" : "⚠";
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-xs font-medium ${m.cls}`}>
      <span aria-hidden="true">{icon}</span> {m.label}
    </span>
  );
}
