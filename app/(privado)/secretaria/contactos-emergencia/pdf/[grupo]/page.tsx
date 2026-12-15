"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Loader2, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Participante } from "@/lib/tipos";

/* ============================================================
   PDF de contactos de emergencia, agrupado por grupo de
   predicación, con la estructura de "Datos de emergencia".
   ============================================================ */

const ROJO = "#7b1e1e";

interface GrupoFila {
  numero: number;
  superintendente_id: string | null;
  auxiliar_id: string | null;
}

const nombreDe = (lista: Participante[], id: string | null) =>
  id ? lista.find((p) => p.id === id)?.nombre_completo || "—" : "";

/** Una tarjeta por persona, como en el PDF de referencia. */
function Ficha({ p }: { p: Participante }) {
  const emergencia = [p.contacto_emergencia_nombre, p.contacto_emergencia_telefono]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="break-inside-avoid rounded-md border-2 px-3 py-2"
      style={{ borderColor: ROJO }}
    >
      <div className="grid gap-x-4 gap-y-1 text-[12.5px] leading-snug sm:grid-cols-[1.1fr_1fr_1fr]">
        <div>
          <p className="font-bold">
            {p.nombre_completo}
            {!p.activo ? " (i)" : ""}
          </p>
          {p.direccion && <p>{p.direccion}</p>}
          {p.telefono && <p>m: {p.telefono}</p>}
          {p.telefono_fijo && <p>c: {p.telefono_fijo}</p>}
          <p className="mt-1">
            Grupo de predicación
            <br />
            {p.grupo ? `GRUPO ${p.grupo}` : "SIN GRUPO"}
          </p>
        </div>
        <div>
          <p>Familiares</p>
          <p className="font-medium">{p.familiares || "Ninguno"}</p>
          <p className="mt-1">Necesidades especiales</p>
          <p className="font-medium">{p.necesidades_especiales || "Ninguno"}</p>
        </div>
        <div>
          <p>Datos de emergencia</p>
          <p className="font-medium">
            {emergencia ? `Contacto de emergencia ${emergencia}` : "Ninguno"}
          </p>
        </div>
      </div>
    </div>
  );
}

export default function PdfContactosEmergencia() {
  const { grupo } = useParams<{ grupo: string }>();
  const router = useRouter();
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [grupos, setGrupos] = useState<GrupoFila[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  const valido =
    grupo === "todos" || grupo === "sin" || /^[1-6]$/.test(grupo || "");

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

  /** Las secciones que entran en este PDF (una por grupo). */
  const secciones = useMemo(() => {
    const claves =
      grupo === "todos" ? ["1", "2", "3", "4", "5", "6", "sin"] : [grupo];
    return claves
      .map((clave) => {
        const numero = clave === "sin" ? null : Number(clave);
        const lista = participantes
          .filter((p) =>
            numero === null ? !p.grupo : p.grupo === numero,
          )
          .sort((a, b) =>
            a.nombre_completo.localeCompare(b.nombre_completo, "es"),
          );
        const g = numero ? grupos.find((x) => x.numero === numero) : null;
        return {
          clave,
          titulo: numero ? `Grupo ${numero}` : "Sin grupo",
          lista,
          superintendente: g ? nombreDe(participantes, g.superintendente_id) : "",
          auxiliar: g ? nombreDe(participantes, g.auxiliar_id) : "",
        };
      })
      .filter((s) => grupo !== "todos" || s.lista.length > 0);
  }, [participantes, grupos, grupo]);

  if (cargando)
    return (
      <p className="flex items-center justify-center gap-2 py-10 text-sm text-suave">
        <Loader2 size={16} className="animate-spin" /> Cargando contactos…
      </p>
    );

  if (!valido)
    return <div className="p-6 text-rojo">Grupo inválido.</div>;

  return (
    <div className="pagina-pdf mx-auto w-full max-w-[1000px] px-4 py-6">
      <div className="no-print mb-6 flex flex-wrap items-center gap-3">
        <Link
          href="/secretaria"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
        >
          <ChevronLeft size={16} /> Secretaría
        </Link>
        <span className="text-sm text-suave">
          Contactos de emergencia ·{" "}
          {grupo === "todos" ? "todos los grupos" : secciones[0]?.titulo}
        </span>
        <button
          onClick={() => window.print()}
          className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-xl bg-teal px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal2"
        >
          <Printer size={16} /> Imprimir / Guardar como PDF
        </button>
      </div>

      {error && (
        <p className="mb-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
          {error}
        </p>
      )}

      <article className="font-serif text-black">
        {secciones.map((s, i) => (
          <section
            key={s.clave}
            style={i > 0 ? { breakBefore: "page" } : undefined}
            className="mb-8"
          >
            <h1
              className="mb-3 text-3xl font-bold tracking-tight"
              style={{ color: ROJO }}
            >
              Este Las Heras
            </h1>
            <div
              className="mb-3 flex flex-wrap items-end justify-between gap-2 border-b pb-1"
              style={{ borderColor: `${ROJO}66` }}
            >
              <div>
                <h2 className="text-lg font-bold">{s.titulo}</h2>
                <p className="text-xs">
                  {s.superintendente ? `Superintendente: ${s.superintendente}` : ""}
                  {s.superintendente && s.auxiliar ? " · " : ""}
                  {s.auxiliar ? `Auxiliar: ${s.auxiliar}` : ""}
                </p>
              </div>
              <span className="text-xs">
                {s.lista.length} persona{s.lista.length === 1 ? "" : "s"}
              </span>
            </div>
            {s.lista.length === 0 ? (
              <p className="py-6 text-sm">No hay personas en este grupo.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {s.lista.map((p) => (
                  <Ficha key={p.id} p={p} />
                ))}
              </div>
            )}
          </section>
        ))}
      </article>

      <footer className="mt-4 flex items-center justify-between border-t border-linea pt-3 text-[10px] text-suave">
        <span>Impreso el {new Date().toLocaleDateString("es-AR")}</span>
        <span>Contactos de emergencia</span>
      </footer>

      <div className="no-print mt-6 flex justify-end">
        <button
          onClick={() => router.push("/secretaria")}
          className="cursor-pointer text-sm font-semibold text-suave hover:text-texto"
        >
          Volver a Secretaría
        </button>
      </div>
    </div>
  );
}
