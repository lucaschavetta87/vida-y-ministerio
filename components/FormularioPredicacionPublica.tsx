"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { Boton, Campo, Etiqueta, Input, Panel, Select } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  diasDeSemana,
  inicioDeSemana,
  moverDias,
  rangoDeSemana,
  tituloDeSemana,
} from "@/lib/planilla";
import {
  tieneClasificacion,
  textoClasificacion,
  type Participante,
} from "@/lib/tipos";
import type { PredicacionPublica, PredicacionUbicacion, PredicacionRetiro } from "@/lib/tipos";

const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"];
const DIA_INDEX: Record<string, number> = {
  Lunes: 0, Martes: 1, Miércoles: 2, Jueves: 3, Viernes: 4,
};

const HORAS_DEFAULT = ["09:30 - 11:00", "17:00 - 19:30"];

/** Una fila de la planilla mientras se la está armando. */
interface Fila {
  clave: string;
  fecha: string;
  dia: string;
  hora: string;
  publicadores: string[];
  ubicacion: string;
  retiro: string;
  es_nota: boolean;
  nota: string;
  /** id de la base; vacío = fila nueva */
  id?: string;
}

let contador = 0;
const nuevaClave = () => `n${Date.now()}-${contador++}`;

const filaVacia = (fecha: string, dia: string, hora: string): Fila => ({
  clave: nuevaClave(),
  fecha,
  dia,
  hora,
  publicadores: [],
  ubicacion: "",
  retiro: "",
  es_nota: false,
  nota: "",
});

/** Filas iniciales de una semana: 2 por día (solo 1 para martes). */
function filasInicialesSemana(semanaInicio: string): Fila[] {
  const dias = diasDeSemana(semanaInicio).slice(0, 5); // lunes a viernes
  const filas: Fila[] = [];
  dias.forEach((fecha, idx) => {
    const dia = DIAS_SEMANA[idx];
    filas.push(filaVacia(fecha, dia, "09:30 - 11:00"));
    filas.push(filaVacia(fecha, dia, "09:30 - 11:00"));
    if (dia !== "Martes") {
      filas.push(filaVacia(fecha, dia, "17:00 - 18:30"));
    }
  });
  return filas;
}

export default function FormularioPredicacionPublica({
  participantes,
  ubicaciones,
  retiros,
  semanaInicio,
  onCambiarSemana,
  onGuardar,
  guardando,
}: {
  participantes: Participante[];
  ubicaciones: PredicacionUbicacion[];
  retiros: PredicacionRetiro[];
  semanaInicio: string;
  onCambiarSemana: (fecha: string) => void;
  onGuardar: (filas: Fila[], semanaInicio: string) => Promise<void>;
  guardando: boolean;
}) {
  const [filas, setFilas] = useState<Fila[]>(() => filasInicialesSemana(semanaInicio));
  const [incluirSiguiente, setIncluirSiguiente] = useState(false);
  const [filasSemana2, setFilasSemana2] = useState<Fila[]>(() =>
    filasInicialesSemana(moverDias(semanaInicio, 7)),
  );
  const [aviso, setAviso] = useState("");
  const [busquedaPub, setBusquedaPub] = useState<Record<string, string>>({});
  const [abiertoPub, setAbiertoPub] = useState<string | null>(null);

  // Recargar filas cuando cambia la semana: si ya hay datos guardados, los carga;
  // si no, arranca con las filas por defecto.
  useEffect(() => {
    let cancelado = false;
    const cargar = async () => {
      const dias = diasDeSemana(semanaInicio).slice(0, 5);
      const { data } = await supabase
        .from("predicacion_publica")
        .select("*")
        .gte("fecha", dias[0])
        .lte("fecha", dias[4])
        .order("fecha", { ascending: true });
      if (cancelado) return;

      const existentes = (data as any[]) || [];
      if (existentes.length === 0) {
        setFilas(filasInicialesSemana(semanaInicio));
      } else {
        // Convertir los datos de la DB a filas editables
        const filasDB: Fila[] = existentes.map((r) => ({
          clave: nuevaClave(),
          fecha: r.fecha,
          dia: DIAS_SEMANA[dias.indexOf(r.fecha)] || "",
          hora: r.hora || "",
          publicadores: r.publicadores || [],
          ubicacion: r.ubicacion || "",
          retiro: r.retiro || "",
          es_nota: r.es_nota || false,
          nota: r.nota || "",
          id: r.id,
        }));
        // Asegurar que cada día tenga al menos las filas por defecto si no hay datos
        const diasConDatos = new Set(filasDB.map((f) => f.fecha));
        const filasFinales = [...filasDB];
        dias.forEach((fecha, idx) => {
          if (!diasConDatos.has(fecha)) {
            const dia = DIAS_SEMANA[idx];
            filasFinales.push(filaVacia(fecha, dia, "09:30 - 11:00"));
            filasFinales.push(filaVacia(fecha, dia, "09:30 - 11:00"));
            if (dia !== "Martes") {
              filasFinales.push(filaVacia(fecha, dia, "17:00 - 18:30"));
            }
          }
        });
        // Ordenar por fecha y luego por hora
        filasFinales.sort((a, b) => {
          if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
          return (a.hora || "").localeCompare(b.hora || "");
        });
        setFilas(filasFinales);
      }

      // Cargar semana siguiente si existe
      const dias2 = diasDeSemana(moverDias(semanaInicio, 7)).slice(0, 5);
      const { data: data2 } = await supabase
        .from("predicacion_publica")
        .select("*")
        .gte("fecha", dias2[0])
        .lte("fecha", dias2[4])
        .order("fecha", { ascending: true });
      if (cancelado) return;
      const existentes2 = (data2 as any[]) || [];
      if (existentes2.length === 0) {
        setFilasSemana2(filasInicialesSemana(moverDias(semanaInicio, 7)));
      } else {
        const filasDB2: Fila[] = existentes2.map((r) => ({
          clave: nuevaClave(),
          fecha: r.fecha,
          dia: DIAS_SEMANA[dias2.indexOf(r.fecha)] || "",
          hora: r.hora || "",
          publicadores: r.publicadores || [],
          ubicacion: r.ubicacion || "",
          retiro: r.retiro || "",
          es_nota: r.es_nota || false,
          nota: r.nota || "",
          id: r.id,
        }));
        const diasConDatos2 = new Set(filasDB2.map((f) => f.fecha));
        const filasFinales2 = [...filasDB2];
        dias2.forEach((fecha, idx) => {
          if (!diasConDatos2.has(fecha)) {
            const dia = DIAS_SEMANA[idx];
            filasFinales2.push(filaVacia(fecha, dia, "09:30 - 11:00"));
            filasFinales2.push(filaVacia(fecha, dia, "09:30 - 11:00"));
            if (dia !== "Martes") {
              filasFinales2.push(filaVacia(fecha, dia, "17:00 - 18:30"));
            }
          }
        });
        filasFinales2.sort((a, b) => {
          if (a.fecha !== b.fecha) return a.fecha.localeCompare(b.fecha);
          return (a.hora || "").localeCompare(b.hora || "");
        });
        setFilasSemana2(filasFinales2);
      }
    };
    cargar();
    return () => { cancelado = true; };
  }, [semanaInicio]);

  const participantesActivos = useMemo(
    () => participantes.filter((p) => p.activo),
    [participantes],
  );

  const filtrarPublicadores = (clave: string) => {
    const q = (busquedaPub[clave] || "").toLowerCase();
    if (!q) return participantesActivos;
    return participantesActivos.filter((p) =>
      p.nombre_completo.toLowerCase().includes(q),
    );
  };

  const agregarFila = (fecha: string, dia: string) => {
    const nueva = filaVacia(fecha, dia, "");
    setFilas((prev) => {
      const idx = prev.findIndex((f) => f.fecha === fecha && f.es_nota);
      if (idx >= 0) {
        const copia = [...prev];
        copia.splice(idx, 0, nueva);
        return copia;
      }
      // agregar al final del grupo de ese día
      const lastIdx = prev.reduce((acc, f, i) => (f.fecha === fecha ? i : acc), -1);
      const copia = [...prev];
      copia.splice(lastIdx + 1, 0, nueva);
      return copia;
    });
  };

  const agregarFeriado = (fecha: string, dia: string) => {
    const nueva: Fila = {
      clave: nuevaClave(),
      fecha,
      dia,
      hora: "",
      publicadores: [],
      ubicacion: "",
      retiro: "",
      es_nota: true,
      nota: "FERIADO",
    };
    setFilas((prev) => {
      const lastIdx = prev.reduce((acc, f, i) => (f.fecha === fecha ? i : acc), -1);
      const copia = [...prev];
      copia.splice(lastIdx + 1, 0, nueva);
      return copia;
    });
  };

  const actualizarFila = (clave: string, cambios: Partial<Fila>) => {
    setFilas((prev) =>
      prev.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)),
    );
  };

  const quitarFila = (clave: string) => {
    setFilas((prev) => prev.filter((f) => f.clave !== clave));
  };

  const togglePublicador = (clave: string, id: string) => {
    setFilas((prev) =>
      prev.map((f) => {
        if (f.clave !== clave) return f;
        const ya = f.publicadores.includes(id);
        const nuevos = ya
          ? f.publicadores.filter((x) => x !== id)
          : [...f.publicadores, id];
        return { ...f, publicadores: nuevos };
      }),
    );
  };

  const guardar = async () => {
    setAviso("");
    // Validar que los publicadores no excedan 3
    const conMasDe3 = filas.some((f) => !f.es_nota && f.publicadores.length > 3);
    if (conMasDe3) {
      setAviso("Máximo 3 publicadores por turno.");
      return;
    }
    // Solo guardar filas que tengan datos (hora, ubicacion o publicadores)
    const tieneDatos = (f: Fila) =>
      f.es_nota || f.hora.trim() !== "" || f.ubicacion.trim() !== "" || f.publicadores.length > 0;
    const todasFilas = (incluirSiguiente ? [...filas, ...filasSemana2] : filas).filter(tieneDatos);
    await onGuardar(todasFilas, semanaInicio);
  };

  const nombreDe = (id: string) =>
    participantes.find((p) => p.id === id)?.nombre_completo || "—";

  const renderFila = (fila: Fila, semanaFilas: Fila[], setSemanaFilas: (fn: (prev: Fila[]) => Fila[]) => void) => {
    if (fila.es_nota) {
      return (
        <tr key={fila.clave} className="border-b border-linea bg-gold/10">
          <td colSpan={5} className="px-3 py-2.5 text-center text-[15px] font-bold tracking-wide uppercase">
            <Input
              value={fila.nota}
              onChange={(e) => setSemanaFilas((prev) => prev.map((f) => (f.clave === fila.clave ? { ...f, nota: e.target.value } : f)))}
              placeholder="FERIADO / nota del día"
              className="w-full text-center font-bold"
            />
          </td>
          <td className="px-2 py-2">
            <button
              type="button"
              onClick={() => setSemanaFilas((prev) => prev.filter((f) => f.clave !== fila.clave))}
              className="cursor-pointer text-rojo hover:text-rojo/80"
              title="Quitar fila"
            >
              <Trash2 size={14} />
            </button>
          </td>
        </tr>
      );
    }

    return (
      <tr key={fila.clave} className="border-b border-linea">
        <td className="px-2 py-2 font-semibold whitespace-nowrap">{fila.dia}</td>
        <td className="px-2 py-2">
          <Input
            value={fila.hora}
            onChange={(e) => setSemanaFilas((prev) => prev.map((f) => (f.clave === fila.clave ? { ...f, hora: e.target.value } : f)))}
            placeholder="09:30 - 11:00"
            className="w-28 text-sm"
          />
        </td>
        <td className="px-2 py-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setAbiertoPub(abiertoPub === fila.clave ? null : fila.clave)}
              className="w-full rounded-lg border border-linea bg-tarjeta2 px-2 py-1.5 text-left text-sm"
            >
              {fila.publicadores.length === 0
                ? "Elegir publicadores…"
                : fila.publicadores.map((id) => nombreDe(id)).join(", ")}
            </button>
            {abiertoPub === fila.clave && (
              <div className="absolute z-10 mt-1 w-64 rounded-xl border border-linea bg-tarjeta shadow-lg p-2">
                <Input
                  value={busquedaPub[fila.clave] || ""}
                  onChange={(e) => setBusquedaPub((prev) => ({ ...prev, [fila.clave]: e.target.value }))}
                  placeholder="Buscar…"
                  className="mb-2 text-sm"
                />
                <div className="max-h-40 overflow-y-auto">
                  {filtrarPublicadores(fila.clave).map((p) => (
                    <label
                      key={p.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-tarjeta2"
                    >
                      <input
                        type="checkbox"
                        checked={fila.publicadores.includes(p.id)}
                        onChange={() => togglePublicador(fila.clave, p.id)}
                        className="h-4 w-4 accent-teal"
                      />
                      <span className="text-sm">{p.nombre_completo}</span>
                    </label>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setAbiertoPub(null)}
                  className="mt-2 w-full rounded-lg bg-teal px-2 py-1 text-xs font-bold text-white"
                >
                  Listo
                </button>
              </div>
            )}
          </div>
        </td>
        <td className="px-2 py-2">
          <Select
            value={fila.ubicacion}
            onChange={(e) => setSemanaFilas((prev) => prev.map((f) => (f.clave === fila.clave ? { ...f, ubicacion: e.target.value } : f)))}
            className="text-sm"
          >
            <option value="">Elegir ubicación…</option>
            {ubicaciones.map((u) => (
              <option key={u.id} value={u.nombre}>
                {u.nombre}
              </option>
            ))}
          </Select>
        </td>
        <td className="px-2 py-2">
          <Select
            value={fila.retiro}
            onChange={(e) => setSemanaFilas((prev) => prev.map((f) => (f.clave === fila.clave ? { ...f, retiro: e.target.value } : f)))}
            className="text-sm"
          >
            <option value="">Elegir retiro…</option>
            {retiros.map((r) => (
              <option key={r.id} value={r.nombre}>
                {r.nombre}
              </option>
            ))}
          </Select>
        </td>
        <td className="px-2 py-2">
          <button
            type="button"
            onClick={() => quitarFila(fila.clave)}
            className="cursor-pointer text-rojo hover:text-rojo/80"
            title="Quitar fila"
          >
            <Trash2 size={14} />
          </button>
        </td>
      </tr>
    );
  };

  const renderSemana = (semanaFilas: Fila[], setSemanaFilas: (fn: (prev: Fila[]) => Fila[]) => void, titulo: string) => {
    // agrupar por día
    const porDia = DIAS_SEMANA.map((dia) => ({
      dia,
      fecha: semanaFilas.find((f) => f.dia === dia)?.fecha || "",
      filas: semanaFilas.filter((f) => f.dia === dia),
    }));

    return (
      <div className="mb-6">
        <h3 className="mb-3 text-lg font-bold">{titulo}</h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-linea text-left text-[11px] tracking-widest text-suave uppercase">
                <th className="px-2 py-2 font-bold">Día</th>
                <th className="px-2 py-2 font-bold">Hora</th>
                <th className="px-2 py-2 font-bold">Publicadores</th>
                <th className="px-2 py-2 font-bold">Ubicación</th>
                <th className="px-2 py-2 font-bold">Retiro</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {porDia.map(({ dia, fecha, filas: filasDia }) => (
                <Fragment key={dia}>
                  {filasDia.map((fila) => renderFila(fila, semanaFilas, setSemanaFilas))}
                  <tr className="border-b border-linea/30">
                    <td colSpan={6} className="px-2 py-1.5">
                      <div className="flex gap-2">
                        <Boton
                          variante="fantasma"
                          className="px-2 py-1 text-xs"
                          onClick={() => agregarFila(fecha, dia)}
                        >
                          <Plus size={12} /> Agregar fila
                        </Boton>
                        <Boton
                          variante="fantasma"
                          className="px-2 py-1 text-xs"
                          onClick={() => agregarFeriado(fecha, dia)}
                        >
                          FERIADO
                        </Boton>
                      </div>
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {aviso && (
        <p className="rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
          {aviso}
        </p>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:w-56">
          <Campo label="Semana">
            <div className="flex gap-2">
              <Boton
                variante="secundario"
                className="px-2 py-1.5"
                onClick={() => onCambiarSemana(moverDias(semanaInicio, -7))}
              >
                <ChevronLeft size={16} />
              </Boton>
              <span className="flex-1 text-center text-sm font-semibold">
                {tituloDeSemana(semanaInicio)}
              </span>
              <Boton
                variante="secundario"
                className="px-2 py-1.5"
                onClick={() => onCambiarSemana(moverDias(semanaInicio, 7))}
              >
                <ChevronRight size={16} />
              </Boton>
            </div>
          </Campo>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={incluirSiguiente}
              onChange={(e) => setIncluirSiguiente(e.target.checked)}
              className="h-4 w-4 accent-teal"
            />
            Incluir semana siguiente
          </label>
          <a
            href={`/servicio/predicacion-publica/pdf/semana/${semanaInicio}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-linea bg-tarjeta2 px-3 py-1.5 text-sm font-semibold text-suave transition-colors hover:border-teal hover:text-teal"
          >
            <FileDown size={15} /> Ver PDF
          </a>
        </div>
      </div>

      {renderSemana(filas, setFilas, "Semana actual")}

      {incluirSiguiente && renderSemana(filasSemana2, setFilasSemana2, "Semana siguiente")}

      <div className="flex justify-end">
        <Boton onClick={guardar} disabled={guardando}>
          {guardando ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
          Guardar Predicación Pública
        </Boton>
      </div>
    </div>
  );
}
