"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, Loader2, Printer } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Participante } from "@/lib/tipos";
import type { PredicacionPublica } from "@/lib/tipos";
import {
  diasDeSemana,
  fechaTabla,
  inicioDeSemana,
  moverDias,
  rangoDeSemana,
} from "@/lib/planilla";

const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];

export default function PdfPredicacionPublica({
  fecha: fechaProp,
  soloLectura = false,
}: {
  fecha?: string;
  soloLectura?: boolean;
} = {}) {
  const params = useParams<{ fecha: string }>();
  const router = useRouter();
  const fecha = fechaProp || params.fecha;
  const clave = typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha : "";

  const [turnos, setTurnos] = useState<PredicacionPublica[]>([]);
  const [conductores, setConductores] = useState<Record<string, string>>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!clave) return;
    let cancelado = false;
    const dias = diasDeSemana(clave).slice(0, 5);
    Promise.all([
      supabase
        .from("predicacion_publica")
        .select("*")
        .gte("fecha", dias[0])
        .lte("fecha", dias[4])
        .order("fecha", { ascending: true }),
      supabase.from("participantes").select("id, nombre_completo"),
    ]).then(([t, p]) => {
      if (cancelado) return;
      setTurnos((t.data as PredicacionPublica[]) || []);
      const mapa: Record<string, string> = {};
      ((p.data as Participante[]) || []).forEach((x) => {
        mapa[x.id] = x.nombre_completo;
      });
      setConductores(mapa);
      setError(t.error?.message || "");
      setCargando(false);
    });
    return () => { cancelado = true; };
  }, [clave]);

  const nombresDe = (ids: string[] | null) =>
    (ids || []).map((id) => conductores[id] || "—").join(" y ");

  if (!clave) return soloLectura ? null : <div className="p-6 text-rojo">Semana inválida.</div>;

  const dias = diasDeSemana(clave).slice(0, 5);
  const rango = rangoDeSemana(clave);

  return (
    <div className="pagina-pdf mx-auto w-full max-w-[1100px]">
      {!soloLectura && (
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/servicio"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:underline"
          >
            <ChevronLeft size={16} /> Servicio
          </Link>
          <a
            href={`/servicio/predicacion-publica/pdf/semana/${moverDias(inicioDeSemana(clave), -7)}`}
            target="_blank"
            className="text-sm font-semibold text-suave hover:text-teal"
          >
            Semana anterior
          </a>
          <a
            href={`/servicio/predicacion-publica/pdf/semana/${moverDias(inicioDeSemana(clave), 7)}`}
            target="_blank"
            className="text-sm font-semibold text-suave hover:text-teal"
          >
            Semana siguiente
          </a>
          <button
            onClick={() => window.print()}
            className="ml-auto inline-flex cursor-pointer items-center gap-2 rounded-xl bg-teal px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-teal2"
          >
            <Printer size={16} /> Imprimir / Guardar como PDF
          </button>
        </div>
      )}

      {cargando ? (
        <p className="flex items-center justify-center gap-2 py-10 text-sm text-suave">
          <Loader2 size={16} className="animate-spin" /> Cargando...
        </p>
      ) : (
        <article className="mx-auto max-w-[1000px]">
          <header className="mb-4 border-b-2 border-texto pb-2">
            <h1 className="text-2xl font-black tracking-wide uppercase text-center">
              Predicación Pública
            </h1>
            <p className="text-center text-lg font-semibold">{rango}</p>
          </header>

          {error && (
            <p className="mt-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
              {error}
            </p>
          )}

          {turnos.length === 0 ? (
            <p className="py-10 text-center text-sm text-suave">
              No hay turnos cargados en esta semana.
            </p>
          ) : (
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="text-white" style={{ background: "#2a6b77" }}>
                  <th className="w-[12%] px-3 py-2 text-left font-bold tracking-wide uppercase">
                    Día
                  </th>
                  <th className="w-[16%] px-3 py-2 text-left font-bold tracking-wide uppercase">
                    Hora
                  </th>
                  <th className="w-[32%] px-3 py-2 text-center font-bold tracking-wide uppercase">
                    Publicadores
                  </th>
                  <th className="w-[20%] px-3 py-2 text-center font-bold tracking-wide uppercase">
                    Ubicación
                  </th>
                  <th className="w-[20%] px-3 py-2 text-center font-bold tracking-wide uppercase">
                    Retiro
                  </th>
                </tr>
              </thead>
              <tbody>
                {dias.map((fecha, i) => {
                  const turnosDelDia = turnos.filter((t) => t.fecha === fecha && (t.es_nota || t.hora || t.ubicacion || (t.publicadores && t.publicadores.length > 0)));
                  const esFeriado = turnosDelDia.some((t) => t.es_nota);
                  if (esFeriado) {
                    const nota = turnosDelDia.find((t) => t.es_nota)?.nota || "FERIADO";
                    return (
                      <tr key={fecha} className="border-b border-linea" style={{ background: i % 2 ? "#f7f7f7" : "#fff" }}>
                        <td colSpan={5} className="px-3 py-2.5 text-center text-[15px] font-bold tracking-wide uppercase">
                          {nota}
                        </td>
                      </tr>
                    );
                  }
                  if (turnosDelDia.length === 0) return null;
                  return (
                    <Fragment key={fecha}>
                      {turnosDelDia.map((t, j) => (
                        <tr
                          key={t.id || j}
                          className="border-b border-linea"
                          style={{ background: i % 2 ? "#f7f7f7" : "#fff" }}
                        >
                          {j === 0 && (
                            <td
                              rowSpan={turnosDelDia.length}
                              className="px-3 py-2 align-middle font-bold tracking-wide whitespace-nowrap uppercase"
                            >
                              {fechaTabla(fecha)}
                            </td>
                          )}
                          <td className="px-3 py-2 font-bold whitespace-nowrap">{t.hora || "—"}</td>
                          <td className="px-3 py-2 text-center font-bold">
                            {nombresDe(t.publicadores)}
                          </td>
                          <td className="px-3 py-2 text-center font-bold uppercase">
                            {t.ubicacion || "—"}
                          </td>
                          <td className="px-3 py-2 text-center font-bold">
                            {t.retiro || "—"}
                          </td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}

          <footer className="mt-3 text-[10px] text-suave">
            Planilla de la semana del {rango.toLowerCase()} · generado el{" "}
            {new Date().toLocaleDateString("es-AR")}
          </footer>
        </article>
      )}

      <div className="no-print mt-6 flex justify-end">
        <button
          onClick={() => router.push("/servicio")}
          className="cursor-pointer text-sm font-semibold text-suave hover:text-texto"
        >
          Volver a Servicio
        </button>
      </div>
    </div>
  );
}
