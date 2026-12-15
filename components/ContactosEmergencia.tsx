"use client";

import { useEffect, useMemo, useState } from "react";
import { FileDown, Loader2, Phone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Panel } from "@/components/ui";
import type { Participante } from "@/lib/tipos";

/* ============================================================
   Contactos de emergencia de toda la congregación, por grupo.
   ============================================================ */

interface GrupoFila {
  numero: number;
  superintendente_id: string | null;
  auxiliar_id: string | null;
}

const nombreDe = (lista: Participante[], id: string | null) =>
  id ? lista.find((p) => p.id === id)?.nombre_completo || "—" : "";

/** Enlace al PDF (se abre en otra pestaña para imprimirlo). */
function EnlacePdf({ grupo, texto }: { grupo: string; texto: string }) {
  return (
    <a
      href={`/secretaria/contactos-emergencia/pdf/${grupo}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-linea bg-tarjeta2 px-3.5 py-2 text-sm font-semibold transition-colors hover:border-teal hover:text-teal"
    >
      <FileDown size={15} /> {texto}
    </a>
  );
}

export default function ContactosEmergencia() {
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [grupos, setGrupos] = useState<GrupoFila[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      supabase.from("participantes").select("*").order("nombre_completo"),
      supabase.from("grupos").select("*").order("numero"),
    ]).then(([p, g]) => {
      if (p.error || g.error) setError((p.error || g.error)?.message || "");
      setParticipantes((p.data as Participante[]) || []);
      setGrupos((g.data as GrupoFila[]) || []);
      setCargando(false);
    });
  }, []);

  const porGrupo = useMemo(() => {
    const mapa = new Map<string, Participante[]>();
    for (let n = 1; n <= 6; n += 1) mapa.set(String(n), []);
    mapa.set("sin", []);
    participantes.forEach((p) => {
      const clave = p.grupo ? String(p.grupo) : "sin";
      if (!mapa.has(clave)) mapa.set(clave, []);
      mapa.get(clave)!.push(p);
    });
    return mapa;
  }, [participantes]);

  if (cargando)
    return (
      <Panel className="flex items-center justify-center gap-2 p-10 text-sm text-suave">
        <Loader2 size={16} className="animate-spin" /> Cargando contactos…
      </Panel>
    );

  return (
    <div>
      {error && (
        <p className="mb-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
          {error}
        </p>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-suave">
          <Phone size={13} className="mr-1 inline" />
          {participantes.length} personas · datos de emergencia por grupo
        </p>
        <EnlacePdf grupo="todos" texto="PDF completo (todos los grupos)" />
      </div>

      {[...porGrupo.entries()].map(([clave, lista]) => {
        if (clave === "sin" && lista.length === 0) return null;
        const numero = clave === "sin" ? null : Number(clave);
        const g = numero ? grupos.find((x) => x.numero === numero) : null;
        return (
          <Panel key={clave} className="mb-5 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea bg-tarjeta2 px-5 py-3">
              <div>
                <h2 className="text-sm font-black">
                  {numero ? `Grupo ${numero}` : "Sin grupo"}
                </h2>
                <p className="text-xs text-suave">
                  {lista.length} persona{lista.length === 1 ? "" : "s"}
                  {g?.superintendente_id
                    ? ` · Sup: ${nombreDe(participantes, g.superintendente_id)}`
                    : ""}
                  {g?.auxiliar_id
                    ? ` · Aux: ${nombreDe(participantes, g.auxiliar_id)}`
                    : ""}
                </p>
              </div>
              <EnlacePdf grupo={clave} texto={`PDF del ${numero ? `grupo ${numero}` : "sin grupo"}`} />
            </div>
            {lista.length === 0 ? (
              <p className="px-5 py-5 text-sm text-suave">No hay personas en este grupo.</p>
            ) : (
              <ul className="divide-y divide-linea/60">
                {lista.map((p) => (
                  <li key={p.id} className="grid gap-2 px-5 py-3 text-sm md:grid-cols-[1.1fr_1fr_1fr]">
                    <div>
                      <p className="font-bold">
                        {p.nombre_completo}
                        {!p.activo && (
                          <span className="ml-1 text-[10px] font-bold text-rojo">(inactivo)</span>
                        )}
                      </p>
                      {p.direccion && <p className="text-xs text-suave">{p.direccion}</p>}
                      <p className="text-xs text-suave">
                        {p.telefono ? `m: ${p.telefono}` : ""}
                        {p.telefono && p.telefono_fijo ? " · " : ""}
                        {p.telefono_fijo ? `c: ${p.telefono_fijo}` : ""}
                      </p>
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-suave uppercase">Familiares</p>
                      <p>{p.familiares || "Ninguno"}</p>
                      <p className="mt-1 font-bold text-suave uppercase">Necesidades especiales</p>
                      <p>{p.necesidades_especiales || "Ninguno"}</p>
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-suave uppercase">Datos de emergencia</p>
                      {p.contacto_emergencia_nombre || p.contacto_emergencia_telefono ? (
                        <p>
                          {p.contacto_emergencia_nombre || "Contacto"}
                          {p.contacto_emergencia_telefono
                            ? ` · ${p.contacto_emergencia_telefono}`
                            : ""}
                        </p>
                      ) : (
                        <p>Ninguno</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        );
      })}
    </div>
  );
}
