import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
// With no keys the app runs on built-in sample data ("demo mode"), so you can try it instantly.
export const LIVE = !!(url && key);
export const supabase = LIVE ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
// Set VITE_COMMERCIAL=true if you show ads or charge money: non-commercial (NC) books are then blocked.
export const COMMERCIAL = import.meta.env.VITE_COMMERCIAL === 'true';
