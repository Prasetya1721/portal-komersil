import { getUser, getCompany } from "@/lib/store";
import { Shell } from "@/components/Shell";

export default function Profil() {
  const user = getUser();
  const company = getCompany();
  return (
    <Shell>
      <h1 className="text-xl font-semibold text-navy-900 mb-4">Profil & Keamanan</h1>
      <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-2xl space-y-4">
        <div>
          <h2 className="text-sm font-semibold text-navy-900 mb-2">Akun</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div><dt className="text-gray-500">Nama</dt><dd className="font-medium">{user.fullName}</dd></div>
            <div><dt className="text-gray-500">Email</dt><dd className="font-medium">{user.email}</dd></div>
            <div><dt className="text-gray-500">Peran</dt><dd className="font-medium capitalize">{user.role}</dd></div>
            <div><dt className="text-gray-500">Perusahaan</dt><dd className="font-medium">{company.name}</dd></div>
          </dl>
        </div>
        <div className="border-t border-gray-200 pt-4">
          <h2 className="text-sm font-semibold text-navy-900 mb-2">Keamanan</h2>
          <div className="space-y-2 text-sm">
            <button className="text-brand-700 hover:underline">Ubah kata sandi</button>
            <br />
            <button className="text-brand-700 hover:underline">Aktifkan MFA (Admin)</button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
