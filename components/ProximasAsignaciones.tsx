"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Etiqueta, Panel } from "@/components/ui";
import { fechaLarga, sumarDias } from "@/lib/plantilla";
import { fechaDeReunion } from "@/lib/asignaciones";
import { inicioDeSemana, tituloDeSemana } from "@/lib/planilla";
import { hoyISO } from "@/lib/historial";

/* ============================================================
   Próximas asignaciones de la persona en las reuniones que
   todavía no pasaron: titular, ayudante o lector de cada tema.
   ============================================================ */

interface Asignacion {
  clave: string;
  /** lunes de la semana */
  semana: string;
  /** día de la reunión */
  fecha: string;
  seccion: string;
  titulo: string;
  duracion: string | null;
  papel: string;
}

interface ReunionFila {
  id: string;
  fecha_inicio: string;
  dia_reunion_entresemana: string | null;
  visita_circuito: boolean | null;
}

interface ParteFila {
  id: string;
  reunion_id: string;
  orden: number;
  seccion: string;
  titulo: string;
  duracion: string | null;
  participante_ids: string[] | null;
  lector_id: string | null;
  tipo: string;
}

/** Cuántas semanas para adelante se miran. */
const SEMANAS = 6;
/** Cuántas asignaciones se muestran como máximo. */
const LIMITE = 12;

export default function ProximasAsignaciones({
  participanteId,
}: {
  participanteId: string;
}) {
  const [reuniones, setReuniones] = useState<ReunionFila[]>([]);
  const [partes, setPartes] = useState<ParteFila[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!participanteId) return;
    let cancelado = false;
    const cargar = async () => {
      const hoy = hoyISO();
      const { data: rs, error: errorR } = await supabase
        .from("reuniones")
        .select("id, fecha_inicio, dia_reunion_entresemana, visita_circuito")
        .gte("fecha_fin", hoy)
        .lte("fecha_inicio", sumarDias(hoy, SEMANAS * 7))
        .order("fecha_inicio");
      if (cancelado) return;
      if (errorR) {
        setError(errorR.message);
        setCargando(false);
        return;
      }
      const lista = (rs as ReunionFila[]) || [];
      setReuniones(lista);
      if (!lista.length) {
        setPartes([]);
        setCargando(false);
        return;
      }
      const { data: ps, error: errorP } = await supabase
        .from("reunion_partes")
        .select(
          "id, reunion_id, orden, seccion, titulo, duracion, participante_ids, lector_id, tipo",
        )
        .in(
          "reunion_id",
          lista.map((r) => r.id),
        )
        .order("orden");
      if (cancelado) return;
      if (errorP) setError(errorP.message);
      setPartes((ps as ParteFila[]) || []);
      setCargando(false);
    };
    void cargar();
    return () => {
      cancelado = true;
    };
  }, [participanteId]);

  const asignaciones = useMemo(() => {
    const hoy = hoyISO();
    const porReunion = new Map(reuniones.map((r) => [r.id, r]));
    const salida: Asignacion[] = [];

    for (const p of partes) {
      const reunion = porReunion.get(p.reunion_id);
      if (!reunion) continue;

      const ids = (p.participante_ids || []).filter(Boolean);
      const papeles: string[] = [];
      const indice = ids.indexOf(participanteId);
      if (indice === 0) papeles.push(ids.length > 1 ? "Titular" : "Asignado");
      else if (indice === 1) papeles.push("Ayudante");
      else if (indice > 1) papeles.push("Acompañante");

      // el lector del Estudio bíblico (en la semana de visita no hay lector)
      const esUltimoNvc =
        p.seccion === "NUESTRA VIDA CRISTIANA" &&
        p.orden >=
          Math.max(
            ...partes
              .filter(
                (x) =>
                  x.reunion_id === p.reunion_id &&
                  x.seccion === "NUESTRA VIDA CRISTIANA" &&
                  x.tipo === "item",
              )
              .map((x) => x.orden),
          );
      if (p.lector_id === participanteId && !(reunion.visita_circuito && esUltimoNvc))
        papeles.push("Lector");

      if (!papeles.length) continue;

      const fecha = fechaDeReunion(
        reunion.fecha_inicio,
        reunion.dia_reunion_entresemana,
      );
      // la reunión de esa semana ya pasó
      if (fecha < hoy) continue;

      salida.push({
        clave: `${p.id}-${papeles.join("-")}`,
        semana: reunion.fecha_inicio,
        fecha,
        seccion: p.seccion,
        titulo: p.titulo,
        duracion: p.duracion,
        papel: papeles.join(" · "),
      });
    }

    return salida
      .sort(
        (a, b) =>
          a.semana.localeCompare(b.semana) || a.titulo.localeCompare(b.titulo),
      )
      .slice(0, LIMITE);
  }, [reuniones, partes, participanteId]);

  const porSemana = useMemo(() => {
    const mapa = new Map<string, Asignacion[]>();
    asignaciones.forEach((a) => {
      const lista = mapa.get(a.semana) || [];
      lista.push(a);
      mapa.set(a.semana, lista);
    });
    return [...mapa.entries()];
  }, [asignaciones]);

  const estaSemana = inicioDeSemana(hoyISO());
  const proximaSemana = sumarDias(estaSemana, 7);
  const nombreSemana = (semana: string) =>
    semana === estaSemana
      ? "Esta semana"
      : semana === proximaSemana
        ? "Próxima semana"
        : tituloDeSemana(semana);

  return (
    <Panel className="p-6">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
        <CalendarDays size={18} /> Próximas asignaciones
      </h2>

      {cargando ? (
        <p className="flex items-center gap-2 text-sm text-suave">
          <Loader2 size={15} className="animate-spin" /> Buscando tus próximas
          asignaciones…
        </p>
      ) : error ? (
        <p className="text-sm text-rojo">{error}</p>
      ) : porSemana.length === 0 ? (
        <p className="text-sm text-suave">
          No tenés asignaciones próximas en las reuniones cargadas.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {porSemana.map(([semana, lista]) => (
            <div key={semana}>
              <h3 className="mb-2 text-[11px] font-black tracking-widest text-suave uppercase">
                {nombreSemana(semana)} ·{" "}
                {fechaLarga(lista[0].fecha)}
              </h3>
              <ul className="flex flex-col gap-2">
                {lista.map((a) => (
                  <li
                    key={a.clave}
                    className="flex items-start justify-between gap-3 rounded-xl border border-linea bg-tarjeta2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold">{a.titulo}</p>
                      <p className="text-[11px] text-suave">
                        {a.seccion}
                        {a.duracion ? ` · ${a.duracion}` : ""}
                      </p>
                    </div>
                    <Etiqueta tono="teal">{a.papel}</Etiqueta>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
