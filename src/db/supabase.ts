import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Les builds web injectent ces valeurs via l'environnement CI. Pour l'APK
// Capacitor, garder une configuration publique de secours lors d'un build local.
const defaultSupabaseUrl = 'https://quvckpanhylwkrjilkoi.supabase.co';
const defaultSupabaseAnonKey = 'sb_publishable_bvJ6rq-VkSDWUwdTPdKHIg_8oPMEfkz';

export const supabase = createClient<Database>(
  supabaseUrl || defaultSupabaseUrl,
  supabaseAnonKey || defaultSupabaseAnonKey,
  {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  },
);
