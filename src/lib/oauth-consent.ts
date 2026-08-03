import { supabase } from "@/integrations/supabase/client";

// Typed wrapper for the beta `supabase.auth.oauth.*` namespace.
export type OAuthDetails = {
  client?: { name?: string; client_id?: string; redirect_uris?: string[] } | null;
  redirect_url?: string;
  redirect_to?: string;
  scope?: string;
  scopes?: string[];
};
export type OAuthResult = { data: OAuthDetails | null; error: { message: string } | null };

export function oauthApi() {
  const a = supabase.auth as unknown as {
    oauth: {
      getAuthorizationDetails: (id: string) => Promise<OAuthResult>;
      approveAuthorization: (id: string) => Promise<OAuthResult>;
      denyAuthorization: (id: string) => Promise<OAuthResult>;
    };
  };
  return a.oauth;
}
