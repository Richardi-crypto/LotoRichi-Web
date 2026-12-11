
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://ayukfltcnhnamtmpiypu.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_OLmO_jsRUihNIIgY4x28Rg_9r1YSqSV';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  db: { schema: 'lotorichi' },
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

// Sesión independiente del organizador
export const supabaseOrganizer = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    db: { schema: 'lotorichi' },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'lotorichi-organizer-auth'
    }
  }
);

// Sesión independiente del participante
export const supabaseParticipant = createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    db: { schema: 'lotorichi' },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'lotorichi-participant-auth'
    }
  }
);
