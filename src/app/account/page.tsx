import { desc, eq } from 'drizzle-orm';
import { AddressesManager, PasswordForm, ProfileForm } from '@/components/AccountForms';
import { db } from '@/db';
import { userAddresses } from '@/db/schema';
import { requireUser } from '@/lib/auth';

export default async function AccountPage() {
  const u = await requireUser('/account');
  const addresses = await db.select({ id: userAddresses.id, label: userAddresses.label, address: userAddresses.address }).from(userAddresses).where(eq(userAddresses.userId, u.id)).orderBy(desc(userAddresses.id));
  return (
    <div className="grid gap-14 lg:grid-cols-2">
      <section><h2 className="mb-6 text-3xl">Персональные данные</h2><ProfileForm initial={{ name: u.name, email: u.email ?? '', phone: u.phone ?? '' }} /></section>
      <section><h2 className="mb-6 text-3xl">Сменить пароль</h2><PasswordForm /></section>
      <section className="lg:col-span-2"><h2 className="mb-6 text-3xl">Адреса доставки</h2><div className="max-w-xl"><AddressesManager initial={addresses} /></div></section>
    </div>
  );
}
