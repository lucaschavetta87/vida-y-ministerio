"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Loader2,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import MapaTerritorios, { LeyendaMapa } from "@/components/MapaTerritorios";
import { Boton, Campo, Etiqueta, Input, Panel } from "@/components/ui";
import {
  estadoDeTerritorios,
  fechaCorta,
  hoyClave,
  mesDe,
  nombreDelMes,
  type SalidaConDetalle,
  type Territorio,
} from "@/lib/territorios";

/* ============================================================
   Reporte de territorios para conductores de salidas.
   Elige el territorio en el mapa, marca las manzanas terminadas
   (o el territorio completo) y guarda la salida del día.
   ============================================================ */

interface Marcado {
  estado: "COMPLETADO" | "PENDIENTE";
  letras: string[];
}

export default function ReportarTerritorio({
  participanteId,
  territorios,
  salidas = [],
  onGuardado,
  editando = null,
  onTerminarEdicion,
}: {
  /** id del conductor que reporta */
  participanteId: string;
  territorios: Territorio[];
  /** salidas del mes, para pintar el mapa */
  salidas?: SalidaConDetalle[];
  onGuardado?: () => void;
  /** salida ya guardada que se está corrigiendo */
  editando?: SalidaConDetalle | null;
  onTerminarEdicion?: () => void;
}) {
  const [fecha, setFecha] = useState(hoyClave());
  const [notas, setNotas] = useState("");
  const [seleccionado, setSeleccionado] = useState<Territorio | null>(null);
  const [letras, setLetras] = useState<string[]>([]);
  const [marcados, setMarcados] = useState<Record<number, Marcado>>({});
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  const colores = useMemo(
    () =>
      estadoDeTerritorios(
        territorios,
        salidas.filter((s) => Array.isArray(s.detalle)),
        mesDe(fecha),
      ),
    [territorios, salidas, fecha],
  );

  /* Al elegir una salida para corregir, se carga en el formulario. */
  useEffect(() => {
    if (!editando) return;
    setFecha(editando.fecha);
    setNotas(editando.notas || "");
    const mapa: Record<number, Marcado> = {};
    (editando.detalle || []).forEach((d) => {
      mapa[d.territorio_numero] = {
        estado: d.estado,
        letras: d.letras || [],
      };
    });
    setMarcados(mapa);
    setSeleccionado(null);
    setLetras([]);
    setAviso("");
    setError("");
  }, [editando]);

  const elegir = (t: Territorio) => {
    setSeleccionado(t);
    setLetras(marcados[t.numero]?.letras || []);
    setAviso("");
  };

  const alternarLetra = (letra: string) =>
    setLetras((prev) =>
      prev.includes(letra)
        ? prev.filter((l) => l !== letra)
        : [...prev, letra].sort((a, b) => a.localeCompare(b)),
    );

  const sinManzanas = (seleccionado?.letras || []).length === 0;

  /** Con todas las manzanas marcadas el territorio queda completo. */
  const estado: Marcado["estado"] = useMemo(() => {
    if (!seleccionado) return "PENDIENTE";
    if (sinManzanas) return "COMPLETADO";
    return letras.length === seleccionado.letras.length
      ? "COMPLETADO"
      : "PENDIENTE";
  }, [seleccionado, sinManzanas, letras]);

  const agregar = () => {
    if (!seleccionado) return;
    if (!sinManzanas && letras.length === 0) {
      setAviso("Marcá al menos una manzana o usá “Territorio completo”.");
      return;
    }
    setMarcados((prev) => ({
      ...prev,
      [seleccionado.numero]: {
        estado,
        letras: sinManzanas ? [] : letras,
      },
    }));
    setSeleccionado(null);
    setLetras([]);
    setAviso("");
  };

  const quitar = (numero: number) =>
    setMarcados((prev) => {
      const copia = { ...prev };
      delete copia[numero];
      return copia;
    });

  const total = Object.keys(marcados).length;
  const completos = Object.values(marcados).filter(
    (m) => m.estado === "COMPLETADO",
  ).length;

  const enviar = async () => {
    const detalle = Object.entries(marcados).map(([numero, m]) => ({
      territorio: Number(numero),
      letras: m.letras,
      estado: m.estado,
    }));
    if (!detalle.length) {
      setAviso("Marcá al menos un territorio.");
      return;
    }
    setEnviando(true);
    setAviso("");
    setError("");
    try {
      const r = await fetch("/api/territorios", {
        method: editando ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editando
            ? { id: editando.id, fecha, notas, detalle }
            : {
                participante_id: participanteId,
                subido_por: participanteId,
                fecha,
                notas,
                detalle,
              },
        ),
      });
      const respuesta = await r.json();
      if (!r.ok) {
        setError(respuesta.error || "No se pudo guardar la salida.");
        return;
      }
      setMarcados({});
      setNotas("");
      setSeleccionado(null);
      setLetras([]);
      setAviso(
        editando
          ? "Salida corregida."
          : `Salida guardada: ${respuesta.completos || 0} completo(s), ${respuesta.pendientes || 0} pendiente(s).`,
      );
      onGuardado?.();
      onTerminarEdicion?.();
    } catch {
      setError("No se pudo guardar. Revisá tu conexión e intentá otra vez.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {editando && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/40 bg-gold/10 px-4 py-2.5 text-sm text-gold">
          <span>
            Corrigiendo la salida del{" "}
            <strong>{fechaCorta(editando.fecha)}</strong>
          </span>
          <Boton variante="secundario" onClick={onTerminarEdicion}>
            Cancelar edición
          </Boton>
        </div>
      )}
      <Panel className="p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo label="Día de la salida">
            <Input
              type="date"
              value={fecha}
              max={hoyClave()}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
            />
          </Campo>
          <Campo label="Observación (opcional)">
            <Input
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              placeholder="Ej: la manzana C no atiende"
            />
          </Campo>
        </div>
      </Panel>

      <Panel className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black">Elegí el territorio en el mapa</h2>
            <p className="text-xs text-suave">
              Tocá el número del territorio que recorriste.
            </p>
          </div>
          {seleccionado && (
            <Etiqueta tono="teal">
              <MapPin size={12} /> Territorio {seleccionado.numero}
            </Etiqueta>
          )}
        </div>
        <MapaTerritorios
          territorios={territorios}
          colores={colores}
          onElegir={elegir}
          seleccionado={seleccionado?.numero ?? null}
        />
        <div className="mt-3">
          <LeyendaMapa />
        </div>
      </Panel>

      {seleccionado && (
        <Panel className="border-teal/40 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black">
              Territorio {seleccionado.numero}
              <span className="ml-2 font-normal text-suave">
                {nombreDelMes(mesDe(fecha))}
              </span>
            </h2>
            <Etiqueta tono={estado === "COMPLETADO" ? "verde" : "neutro"}>
              {estado === "COMPLETADO" ? "Completo" : "A medias"}
            </Etiqueta>
          </div>

          {sinManzanas ? (
            <p className="mb-3 flex items-center gap-2 text-sm text-suave">
              <AlertTriangle size={15} />
              Este territorio no tiene manzanas cargadas: se marca completo.
            </p>
          ) : (
            <>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {seleccionado.letras.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => alternarLetra(l)}
                    className={
                      "h-9 w-9 cursor-pointer rounded-lg border-2 text-sm font-bold transition-colors " +
                      (letras.includes(l)
                        ? "border-teal bg-teal text-fondo"
                        : "border-linea text-suave hover:border-suave")
                    }
                  >
                    {l}
                  </button>
                ))}
              </div>
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setLetras(seleccionado.letras)}
                  className="cursor-pointer font-semibold text-teal hover:underline"
                >
                  Todo el territorio
                </button>
                <span className="text-suave">·</span>
                <button
                  type="button"
                  onClick={() => setLetras([])}
                  className="cursor-pointer font-semibold text-suave hover:underline"
                >
                  Ninguna
                </button>
                <span className="text-suave">
                  {letras.length
                    ? `Terminadas: ${letras.join(", ")}`
                    : "Todavía no marcaste manzanas"}
                </span>
              </div>
            </>
          )}

          <div className="flex justify-end">
            <Boton onClick={agregar}>
              <Check size={15} /> Agregar a la salida
            </Boton>
          </div>
        </Panel>
      )}

      {total > 0 && (
        <Panel className="p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-black">
              Territorios de esta salida ({total})
            </h2>
            <div className="flex items-center gap-2">
              <Etiqueta tono="verde">{completos} completo(s)</Etiqueta>
              {total - completos > 0 && (
                <Etiqueta tono="neutro">{total - completos} pendiente(s)</Etiqueta>
              )}
            </div>
          </div>
          <ul className="flex flex-wrap gap-2">
            {Object.entries(marcados)
              .sort(([a], [b]) => Number(a) - Number(b))
              .map(([numero, m]) => (
                <li
                  key={numero}
                  className="flex items-center gap-2 rounded-lg border border-linea bg-tarjeta2 px-2.5 py-1.5 text-sm"
                >
                  <span className="font-bold">{numero}</span>
                  <span className="text-xs text-suave">
                    {m.estado === "COMPLETADO"
                      ? "completo"
                      : m.letras.join(", ") || "a medias"}
                  </span>
                  <button
                    type="button"
                    onClick={() => quitar(Number(numero))}
                    className="cursor-pointer text-suave hover:text-rojo"
                    title="Quitar"
                  >
                    <Trash2 size={13} />
                  </button>
                </li>
              ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-suave">
              Se guarda con la fecha elegida arriba.
            </span>
            <Boton onClick={enviar} disabled={enviando}>
              {enviando ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <CheckCircle2 size={15} />
              )}
              {editando ? "Guardar cambios" : "Guardar salida"}
            </Boton>
          </div>
        </Panel>
      )}

      {aviso && (
        <p className="rounded-xl border border-teal/40 bg-teal/10 px-3 py-2 text-sm text-teal">
          {aviso}
        </p>
      )}
      {error && (
        <p className="rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
          {error}
        </p>
      )}
    </div>
  );
}

/* ============================================================
   Resumen de las salidas de territorio registradas.
   ============================================================ */

export function ResumenSalidasTerritorio({
  salidas,
  nombreDe,
  mes,
  limite = 12,
  titulo = "Salidas de territorio registradas",
  puedeAdministrar,
  onEditar,
  onBorrar,
}: {
  salidas: SalidaConDetalle[];
  nombreDe: (id: string | null | undefined) => string;
  /** 'YYYY-MM' para ver solo ese mes */
  mes?: string;
  limite?: number;
  titulo?: string;
  /** si la sesión puede corregir o borrar esa salida */
  puedeAdministrar?: (s: SalidaConDetalle) => boolean;
  onEditar?: (s: SalidaConDetalle) => void;
  onBorrar?: (s: SalidaConDetalle) => void;
}) {
  const lista = useMemo(
    () =>
      [...salidas]
        .filter((s) => !mes || mesDe(s.fecha) === mes)
        .sort((a, b) => (b.fecha || "").localeCompare(a.fecha || ""))
        .slice(0, limite),
    [salidas, mes, limite],
  );

  return (
    <Panel className="mb-4 overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea px-4 py-2.5">
        <h2 className="text-sm font-black">{titulo}</h2>
        <span className="text-xs text-suave">
          {mes ? nombreDelMes(mes) : "últimas"} · {lista.length}
          {lista.length === limite ? " (mostrando las últimas)" : ""}
        </span>
      </div>
      {lista.length === 0 ? (
        <p className="px-4 py-4 text-sm text-suave">
          Todavía no hay territorios reportados{mes ? ` en ${nombreDelMes(mes)}` : ""}.
        </p>
      ) : (
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-linea text-left text-[11px] tracking-widest text-suave uppercase">
              <th className="px-4 py-2 font-bold">Día</th>
              <th className="px-4 py-2 font-bold">Territorios</th>
              <th className="px-4 py-2 font-bold">Lo reportó</th>
              <th className="px-4 py-2 font-bold">Observación</th>
              {(onEditar || onBorrar) && (
                <th className="px-4 py-2 text-right font-bold">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody>
            {lista.map((s) => {
              const permite = puedeAdministrar ? puedeAdministrar(s) : false;
              return (
                <tr key={s.id} className="border-b border-linea/60 last:border-0">
                  <td className="px-4 py-2.5 font-semibold whitespace-nowrap">
                    {fechaCorta(s.fecha)}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="flex flex-wrap gap-1.5">
                      {(s.detalle || []).map((d) => (
                        <span
                          key={d.id}
                          className={
                            "rounded border px-1.5 py-0.5 text-[11px] font-bold " +
                            (d.estado === "COMPLETADO"
                              ? "border-verde/50 bg-verde/10 text-verde"
                              : "border-gold/50 bg-gold/10 text-gold")
                          }
                        >
                          {d.territorio_numero}
                          {d.estado === "PENDIENTE" && d.letras.length
                            ? ` (${d.letras.join(",")})`
                            : ""}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {nombreDe(s.registrado_por || s.conductor_id)}
                  </td>
                  <td className="max-w-[260px] px-4 py-2.5 text-xs text-suave">
                    {s.notas || "—"}
                  </td>
                  {(onEditar || onBorrar) && (
                    <td className="px-4 py-2.5">
                      {permite && (
                        <div className="flex justify-end gap-1">
                          {onEditar && (
                            <button
                              type="button"
                              onClick={() => onEditar(s)}
                              className="cursor-pointer rounded-lg border border-linea p-1.5 text-suave transition-colors hover:border-teal hover:text-teal"
                              title="Corregir"
                            >
                              <Pencil size={13} />
                            </button>
                          )}
                          {onBorrar && (
                            <button
                              type="button"
                              onClick={() => onBorrar(s)}
                              className="cursor-pointer rounded-lg border border-linea p-1.5 text-suave transition-colors hover:border-rojo hover:text-rojo"
                              title="Borrar"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
