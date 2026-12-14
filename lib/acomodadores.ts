import { supabase } from "./supabase";

/* ============================================================
   Rol de acomodador: los que pueden cargar la asistencia a las
   reuniones (acomodador, de puerta o de auditorio).
   ============================================================ */

/** ¿Tiene la asignación de Acomodador (rol activo)? */
export async function esAcomodador(participanteId: string): Promise<boolean> {
  const { data: rolesA, error: errorRoles } = await supabase
    .from("roles")
    .select("id")
    .eq("activo", true)
    .or("slug.eq.acomodador,nombre.ilike.*acomodador*");

  if (errorRoles) throw errorRoles;
  const ids = ((rolesA as { id: string }[]) || []).map((r) => r.id);
  if (!ids.length) return false;

  const { data, error } = await supabase
    .from("participante_roles")
    .select("role_id")
    .eq("participante_id", participanteId)
    .in("role_id", ids);

  if (error) throw error;
  return Boolean(data?.length);
}
