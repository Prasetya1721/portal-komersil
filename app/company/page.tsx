import { getCompany } from "@/lib/store";
import { Shell } from "@/components/Shell";

const field = (label: string, value: string | null) => (
  <div className="bg-gray-50 border border-gray-200 rounded-md p-3">
    <dt className="text-xs text-gray-500 mb-1">{label}</dt>
    <dd className="font-medium text-gray-900 text-sm">{value || "-"}</dd>
  </div>
);

export default function MyCompanyPage() {
  const company = getCompany();
  return (
    <Shell>
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-navy-900">Profil Perusahaan</h1>
          <p className="text-sm text-gray-500">Data perusahaan Anda di BKI Komersil.</p>
        </div>
      </div>
      <section className="bg-white border border-gray-200 rounded-lg p-6 max-w-3xl">
        <h2 className="text-base font-semibold text-navy-900 mb-4">Identitas</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {field("Nama perusahaan", company.name)}
          {field("Bidang usaha", company.businessField)}
          {field("Alamat", company.address)}
        </dl>
        <h2 className="text-base font-semibold text-navy-900 mb-4">Kontak PIC</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
          {field("PIC utama", company.picName)}
          {field("PIC cadangan", company.picBackupName)}
          {field("Email PIC", company.picEmail)}
          {field("WhatsApp PIC", company.picWhatsapp)}
        </dl>
        <h2 className="text-base font-semibold text-navy-900 mb-4">Account Officer BKI</h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {field("Nama", company.accountOfficer)}
          {field("Email", company.accountOfficerEmail)}
          {field("Telepon", company.accountOfficerPhone)}
        </dl>
      </section>
    </Shell>
  );
}

