import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesUpdate, Database } from "@/integrations/supabase/types";

export type Profile = Tables<"profiles">;
export type AppRole = Database["public"]["Enums"]["app_role"];

export async function obterUsuarioAtual() {
  const { data } = await supabase.auth.getUser();
  return data.user ?? null;
}

export async function obterProfile(): Promise<Profile | null> {
  const user = await obterUsuarioAtual();
  if (!user) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function atualizarProfile(patch: TablesUpdate<"profiles">) {
  const user = await obterUsuarioAtual();
  if (!user) throw new Error("Não autenticado");
  const { data, error } = await supabase
    .from("profiles")
    .upsert({ id: user.id, ...patch }, { onConflict: "id" })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function alterarSenha(novaSenha: string) {
  const { error } = await supabase.auth.updateUser({ password: novaSenha });
  if (error) throw error;
}

export async function papeisDoUsuario(userId: string): Promise<AppRole[]> {
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId);
  if (error) throw error;
  return (data ?? []).map((r) => r.role as AppRole);
}
