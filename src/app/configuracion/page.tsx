import { redirect } from 'next/navigation';
import AppShell from '@/components/AppShell';
import SettingsStudio from '@/components/SettingsStudio';
import { AI_PROVIDER_LIST } from '@/lib/ai/catalog';
import { getUserAISettingsSummary } from '@/lib/ai/settings';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export default async function ConfiguracionPage() {
  const { supabase, user } = await getAuthenticatedUser();
  if (!user) {
    redirect('/login?next=%2Fconfiguracion');
  }

  const settings = await getUserAISettingsSummary(supabase, user.id);

  return (
    <AppShell userEmail={user.email ?? 'docente'}>
      <SettingsStudio
        initialSettings={settings}
        providersCatalog={AI_PROVIDER_LIST}
      />
    </AppShell>
  );
}
