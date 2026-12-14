"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Loader2,
  MapPin,
  NotebookPen,
  Pencil,
  RotateCcw,
  Settings2,
  Trash2,
  Users,
} from "lucide-react";
import MapaTerritorios, { LeyendaMapa } from "@/components/MapaTerritorios";
import PanelTerritoriosPersonales from "@/components/PanelTerritoriosPersonales";
import FormularioSalidas from "@/components/FormularioSalidas";
import FormularioPredicacionPublica from "@/components/FormularioPredicacionPublica";
import ReportarTerritorio, {
  ResumenSalidasTerritorio,
} from "@/components/ReportarTerritorio";
import { Boton, Campo, Etiqueta, Modal, Panel, Select, Textarea, Titulo } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import {
  LETRAS,
  ZONAS,
  esConductorSalidas,
  estadoDeTerritorios,
  fechaCorta,
  hoyClave,
  mesDe,
  nombreDelMes,
  ultimasVisitas,
  ultimosMeses,
  type SalidaConDetalle,
  type SalidaTerritorioDetalle,
  type Territorio,
} from "@/lib/territorios";
import type { Participante } from "@/lib/tipos";
import { etiquetaMes, mesActual } from "@/lib/informes";
import { moverDias, inicioDeSemana } from "@/lib/planilla";

type Pestana =
  | "territorio"
  | "salidas"
  | "personales"
  | "predicacion-publica"
  | "conductores";

export default function PaginaServicio() {
  const [pestana, setPestana] = useState<Pestana>("territorio");
  const [mes, setMes] = useState(mesDe(hoyClave()));
  const [meses, setMeses] = useState<string[]>([mesDe(hoyClave())]);
  const [semanaPredicacion, setSemanaPredicacion] = useState<string>(inicioDeSemana(hoyClave()));

  const [territorios, setTerritorios] = useState<Territorio[]>([]);
  const [salidas, setSalidas] = useState<SalidaConDetalle[]>([]);
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [ubicaciones, setUbicaciones] = useState<{ id: string; nombre: string; orden: number }[]>([]);
  const [retiros, setRetiros] = useState<{ id: string; nombre: string; orden: number }[]>([]);
  const [cargando, setCargando] = useState(true);
  const [aviso, setAviso] = useState("");
  const [editandoTerritorios, setEditandoTerritorios] = useState(false);
  const [viendo, setViendo] = useState<Territorio | null>(null);
  /** número de territorio → publicador que lo tiene asignado */
  const [personales, setPersonales] = useState<Record<number, string>>({});
  const [archivoSalida, setArchivoSalida] = useState<{ archivo_url: string } | null>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const [esConductor, setEsConductor] = useState(false);
  /** id de la persona con la sesión iniciada */
  const [miId, setMiId] = useState("");
  const [miAdmin, setMiAdmin] = useState(false);
  const [miPermisos, setMiPermisos] = useState<string[]>([]);
  /** salida que se está corrigiendo en la pestaña Conductores */
  const [editandoSalida, setEditandoSalida] = useState<SalidaConDetalle | null>(
    null,
  );

  /* ---------- datos ---------- */

  const cargarTerritorios = useCallback(async () => {
    const { data, error } = await supabase
      .from("territorios")
      .select("*")
      .order("numero");
    if (error) setAviso("No se pudieron leer los territorios. Pegá migracion_v10.sql.");
    setTerritorios((data as Territorio[]) || []);
  }, []);

  const cargarArchivo = useCallback(async () => {
    const res = await fetch(`/api/salidas/archivo?clave=${encodeURIComponent(mes)}`);
    const data = await res.json();
    setArchivoSalida(data?.archivo || null);
  }, [mes]);

  const cargarSalidas = useCallback(async () => {
    const { data: cabeceras } = await supabase
      .from("territorios_salidas")
      .select("*")
      .order("fecha", { ascending: false });
    const lista = (cabeceras || []) as SalidaConDetalle[];
    if (!lista.length) {
      setSalidas([]);
      return;
    }
    const { data: detalles } = await supabase
      .from("territorios_salidas_detalle")
      .select("*")
      .in(
        "salida_id",
        lista.map((s) => s.id),
      );
    const porSalida = new Map<string, SalidaTerritorioDetalle[]>();
    ((detalles || []) as SalidaTerritorioDetalle[]).forEach((d) => {
      const arr = porSalida.get(d.salida_id) || [];
      arr.push(d);
      porSalida.set(d.salida_id, arr);
    });
    setSalidas(
      lista.map((s) => ({
        ...s,
        detalle: (porSalida.get(s.id) || []).sort(
          (a, b) => a.territorio_numero - b.territorio_numero,
        ),
      })),
    );
  }, []);

  /**
   * Si una salida se carga desde la pestaña Conductores en otra
   * pestaña del navegador, al volver se refresca el mapa y las listas
   * (no toca la planilla).
   */
  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      void cargarTerritorios();
      void cargarSalidas();
    };
    window.addEventListener("focus", alVolver);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      window.removeEventListener("focus", alVolver);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [cargarTerritorios, cargarSalidas]);

  useEffect(() => {
    fetch("/api/me")
      .then((r) => r.json())
      .then(async (data) => {
        const pid = data?.participanteId;
        if (!pid) return;
        setMiId(pid);
        setMiAdmin(!!data?.admin);
        setMiPermisos((data?.permisos as string[]) || []);
        const { data: persona } = await supabase
          .from("participantes")
          .select("id, genero, activo, conductor_salidas_aprobado")
          .eq("id", pid)
          .maybeSingle();
        setEsConductor(
          esConductorSalidas(
            persona as Parameters<typeof esConductorSalidas>[0],
          ),
        );
      });
  }, []);

  useEffect(() => {
    Promise.all([
      cargarTerritorios(),
      cargarSalidas(),
      cargarArchivo(),
      supabase.from("participantes").select("*"),
      supabase.from("territorios_personales").select("publicador_id, territorio_numero"),
      supabase.from("predicacion_ubicaciones").select("*").order("orden"),
      supabase.from("predicacion_retiro").select("*").order("orden"),
    ]).then(([, , , p, pe, u, r]) => {
      const personas = (p.data as Participante[]) || [];
      setParticipantes(personas);
      setUbicaciones((u.data as { id: string; nombre: string; orden: number }[]) || []);
      setRetiros((r.data as { id: string; nombre: string; orden: number }[]) || []);
      const mapa: Record<number, string> = {};
      (
        (pe.data as { publicador_id: string; territorio_numero: number }[]) || []
      ).forEach((a) => {
        mapa[a.territorio_numero] =
          personas.find((x) => x.id === a.publicador_id)?.nombre_completo || "alguien";
      });
      setPersonales(mapa);
    });
    setCargando(false);
  }, [cargarTerritorios, cargarSalidas]);

  /** Los meses que tienen salidas, para el selector. */
  const mesesDisponibles = useMemo(() => {
    const conDatos = new Set(salidas.map((s) => mesDe(s.fecha)));
    return ultimosMeses(24).filter((m) => conDatos.has(m));
  }, [salidas]);

  useEffect(() => {
    setMeses([...new Set([mesDe(hoyClave()), ...mesesDisponibles])]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [salidas.length]);

  /* ---------- cálculos del mes ---------- */

  const colores = useMemo(
    () => estadoDeTerritorios(territorios, salidas, mes),
    [territorios, salidas, mes],
  );

  const delMes = useMemo(
    () => salidas.filter((s) => mesDe(s.fecha) === mes),
    [salidas, mes],
  );

  const ultimoVisto = useMemo(() => ultimasVisitas(salidas), [salidas]);

  const completos = territorios.filter(
    (t) => t.activo && colores[t.numero]?.estado === "COMPLETADO",
  );
  const aMedias = territorios.filter(
    (t) => t.activo && colores[t.numero]?.estado === "PENDIENTE",
  );
  const disponibles = territorios.filter(
    (t) => t.activo && colores[t.numero]?.estado === "DISPONIBLE",
  );

  const nombreDe = useCallback(
    (id: string | null | undefined) =>
      participantes.find((p) => p.id === id)?.nombre_completo || "—",
    [participantes],
  );

  /** Quién puede corregir o borrar una salida: el que la reportó, secretaría o el admin. */
  const puedeAdministrarSalida = useCallback(
    (s: SalidaConDetalle) => {
      if (miAdmin || miPermisos.includes("secretaria")) return true;
      if (!miId) return false;
      return [s.conductor_id, s.registrado_por].filter(Boolean).includes(miId);
    },
    [miAdmin, miPermisos, miId],
  );

  const borrarSalida = async (id: string) => {
    if (!window.confirm("¿Borrar esta salida de territorio?")) return;
    const r = await fetch(`/api/territorios?id=${id}`, { method: "DELETE" });
    const respuesta = await r.json().catch(() => ({}));
    if (!r.ok) {
      setAviso(respuesta.error || "No se pudo borrar la salida.");
      return;
    }
    setAviso("Salida borrada.");
    if (editandoSalida?.id === id) setEditandoSalida(null);
    await cargarSalidas();
  };

  const subirArchivoSalida = async (file: File) => {
    const form = new FormData();
    form.append("archivo", file);
    form.append("clave", mes);
    const res = await fetch("/api/salidas/archivo", { method: "POST", body: form });
    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text || "Respuesta inválida del servidor." };
    }
    if (!res.ok) {
      setAviso(data.error || "No se pudo subir el archivo.");
      return;
    }
    await cargarArchivo();
    setAviso("Archivo subido.");
  };

  const guardarObservaciones = async (
    numero: number,
    texto: string,
    letras: string[],
  ) => {
    const { error } = await supabase
      .from("territorios")
      .update({
        observaciones: texto.trim() || null,
        letras: letras.length ? letras : [],
      })
      .eq("numero", numero);
    if (error) setAviso(error.message);
    else setAviso("");
    await cargarTerritorios();
  };

  const guardarTerritorio = async (t: Territorio) => {
    const { error } = await supabase
      .from("territorios")
      .update({ letras: t.letras })
      .eq("numero", t.numero);
    if (error) setAviso(error.message);
    else setAviso("");
    await cargarTerritorios();
  };

  /* ------------------------------------------------------------------ */

  const tabs = (
    <div className="no-print mb-6 flex gap-1 overflow-x-auto border-b border-linea">
      {([
        { valor: "territorio", texto: "Territorio", Icono: MapPin },
        { valor: "salidas", texto: "Salidas al ministerio", Icono: CalendarRange },
        { valor: "personales", texto: "Territorios personales", Icono: NotebookPen },
        { valor: "predicacion-publica", texto: "Predicación Pública", Icono: CalendarRange },
        ...(esConductor
          ? [{ valor: "conductores" as const, texto: "Conductores", Icono: Users }]
          : []),
      ] as const).map(({ valor, texto, Icono }) => (
        <button
          key={valor}
          onClick={() => setPestana(valor)}
          className={cn(
            "flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-bold whitespace-nowrap transition-colors",
            pestana === valor
              ? "border-teal text-teal"
              : "border-transparent text-suave hover:text-texto",
          )}
        >
          <Icono size={15} />
          {texto}
        </button>
      ))}
    </div>
  );

  if (cargando) {
    return (
      <Panel className="flex items-center justify-center gap-2 p-10 text-sm text-suave">
        <Loader2 size={16} className="animate-spin" /> Cargando servicio…
      </Panel>
    );
  }

  /* ---------------- pestaña territorio ---------------- */
  if (pestana === "territorio") {
    return (
      <div>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Titulo>Territorio</Titulo>
          <div className="no-print flex flex-wrap items-end gap-3">
            <Campo label="Mes" className="w-48">
              <Select value={mes} onChange={(e) => setMes(e.target.value)}>
                {meses.map((m) => (
                  <option key={m} value={m}>
                    {nombreDelMes(m)}
                  </option>
                ))}
              </Select>
            </Campo>
            <Boton
              variante="fantasma"
              onClick={() => {
                void cargarTerritorios();
                void cargarSalidas();
              }}
              title="Volver a leer los territorios hechos"
            >
              <RotateCcw size={15} /> Actualizar
            </Boton>
            <Boton
              variante="secundario"
              onClick={() => setEditandoTerritorios(true)}
            >
              <Settings2 size={15} /> Territorios
            </Boton>
          </div>
        </div>

        {tabs}

        {aviso && (
          <p className="mb-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
            {aviso}
          </p>
        )}

        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Etiqueta tono="verde">Completados: {completos.length} / 69</Etiqueta>
          <Etiqueta tono="neutro">A medias: {aMedias.length}</Etiqueta>
          <Etiqueta>Disponibles: {disponibles.length}</Etiqueta>
        </div>

        <Panel className="mb-6 p-4">
          <MapaTerritorios
            territorios={territorios}
            colores={colores}
            onElegir={(t) => setViendo(t)}
          />
          <div className="mt-3">
            <LeyendaMapa />
          </div>
        </Panel>

        <Panel className="mb-6 p-5">
          <h2 className="mb-3 text-sm font-black">
            Territorios pendientes de {nombreDelMes(mes)}
          </h2>
          {aMedias.length === 0 && disponibles.length === 0 ? (
            <p className="text-sm text-verde">
              Los 69 territorios están completos este mes.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[...aMedias, ...disponibles].map((t) => {
                const estado = colores[t.numero]?.estado;
                return (
                  <div
                    key={t.numero}
                    className="flex items-center justify-between gap-2 rounded-xl border border-linea bg-tarjeta2 px-3 py-2"
                  >
                    <span className="text-sm">
                      <strong>{t.numero}</strong>{" "}
                      <span className="text-xs text-suave">
                        {t.letras.join(" · ")}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {estado === "PENDIENTE" && (
                        <Etiqueta tono="neutro">
                          quedó:{" "}
                          {(colores[t.numero]?.letrasHechas || []).join(" ") || "parcial"}
                        </Etiqueta>
                      )}
                      {ultimoVisto[t.numero] ? (
                        <span className="text-[10px] text-suave">
                          {fechaCorta(ultimoVisto[t.numero])}
                        </span>
                      ) : (
                        <span className="text-[10px] text-suave">nunca</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>

        <Panel className="overflow-x-auto">
          <div className="border-b border-linea px-5 py-3">
            <h2 className="text-sm font-black">Salidas registradas en {nombreDelMes(mes)}</h2>
          </div>
          {delMes.length === 0 ? (
            <p className="p-6 text-sm text-suave">
              Todavía no hay salidas cargadas este mes. Se cargan desde la pestaña{" "}
              <strong>Conductores</strong>.
            </p>
          ) : (
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-[11px] tracking-widest text-suave uppercase">
                  <th className="px-5 py-2.5 font-bold">Día</th>
                  <th className="px-5 py-2.5 font-bold">Conductor</th>
                  <th className="px-5 py-2.5 font-bold">Completados</th>
                  <th className="px-5 py-2.5 font-bold">Pendientes</th>
                  <th className="px-5 py-2.5 font-bold">Notas</th>
                  <th className="px-5 py-2.5 text-right font-bold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {delMes.map((s) => (
                  <tr key={s.id} className="border-b border-linea/60">
                    <td className="px-5 py-3 font-semibold">{fechaCorta(s.fecha)}</td>
                    <td className="px-5 py-3">{nombreDe(s.conductor_id)}</td>
                    <td className="px-5 py-3">
                      {s.detalle
                        .filter((d) => d.estado === "COMPLETADO")
                        .map((d) => d.territorio_numero)
                        .join(", ") || "—"}
                    </td>
                    <td className="px-5 py-3">
                      {s.detalle
                        .filter((d) => d.estado === "PENDIENTE")
                        .map(
                          (d) =>
                            `${d.territorio_numero}${
                              d.letras.length ? ` (${d.letras.join(",")})` : ""
                            }`,
                        )
                        .join(", ") || "—"}
                    </td>
                    <td className="px-5 py-3 text-xs text-suave">{s.notas || "—"}</td>
                    <td className="px-5 py-3">
                      {puedeAdministrarSalida(s) && (
                        <div className="flex justify-end">
                          <button
                            onClick={() => borrarSalida(s.id)}
                            className="cursor-pointer rounded-lg border border-linea p-2 text-suave transition-colors hover:border-rojo hover:text-rojo"
                            title="Borrar"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>

        {/* ---- ver un territorio (modal) ---- */}
        {viendo && (
          <ModalTerritorio
            territorio={viendo}
            estado={colores[viendo.numero]?.estado || "DISPONIBLE"}
            ultimaVisita={ultimoVisto[viendo.numero] || null}
            fechaCompletado={colores[viendo.numero]?.ultima || null}
            personal={personales[viendo.numero] || null}
            onCerrar={() => setViendo(null)}
            onGuardar={guardarObservaciones}
          />
        )}

        {editandoTerritorios && (
          <Panel className="mt-6 p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black">Territorios</h2>
                <p className="text-xs text-suave">
                  Corregí las manzanas si alguna no está bien
                </p>
              </div>
              <Boton variante="fantasma" onClick={() => setEditandoTerritorios(false)}>
                Cerrar
              </Boton>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {territorios.map((t) => (
                <TerritorioEditor key={t.numero} territorio={t} onGuardar={guardarTerritorio} />
              ))}
            </div>
          </Panel>
        )}
      </div>
    );
  }

  /* ---------------- pestaña territorios personales ---------------- */
  if (pestana === "personales")
    return (
      <div>
        <Titulo>Servicio</Titulo>
        {tabs}
        <PanelTerritoriosPersonales
          participantes={participantes}
          territorios={territorios}
        />
      </div>
    );

  /* ---------------- pestaña predicación pública ---------------- */
  if ((pestana as string) === "predicacion-publica")
    return (
      <div>
        <Titulo>Servicio</Titulo>
        {tabs}
        <FormularioPredicacionPublica
          participantes={participantes}
          ubicaciones={ubicaciones}
          retiros={retiros}
          semanaInicio={semanaPredicacion}
          onCambiarSemana={(f) => setSemanaPredicacion(inicioDeSemana(f))}
          onGuardar={async (filas, semanaInicio) => {
            // guardar en DB
            const { error } = await supabase
              .from("predicacion_publica")
              .delete()
              .gte("fecha", semanaInicio)
              .lte("fecha", moverDias(semanaInicio, 6));
            if (error) { setAviso(error.message); return; }
            const rows = filas.map((f) => ({
              fecha: f.fecha,
              semana_inicio: semanaInicio,
              hora: f.hora || null,
              ubicacion: f.ubicacion || null,
              retiro: f.retiro || null,
              publicadores: f.publicadores.length ? f.publicadores : null,
              es_nota: f.es_nota,
              nota: f.nota || null,
            }));
            const { error: e2 } = await supabase.from("predicacion_publica").insert(rows);
            if (e2) setAviso(e2.message);
            else setAviso("Predicación pública guardada.");
          }}
          guardando={false}
        />
      </div>
    );

  /* ---------------- pestaña conductores ---------------- */
  if (pestana === "conductores")
    return (
      <div>
        <Titulo>Servicio</Titulo>
        {tabs}
        {aviso && (
          <p className="mb-4 rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
            {aviso}
          </p>
        )}
        <ResumenSalidasTerritorio
          salidas={delMes}
          nombreDe={nombreDe}
          mes={mes}
          titulo="Territorios reportados este mes"
          puedeAdministrar={puedeAdministrarSalida}
          onEditar={setEditandoSalida}
          onBorrar={(s) => void borrarSalida(s.id)}
        />
        {miId || editandoSalida ? (
          <ReportarTerritorio
            participanteId={miId}
            territorios={territorios}
            salidas={salidas}
            onGuardado={() => void cargarSalidas()}
            editando={editandoSalida}
            onTerminarEdicion={() => setEditandoSalida(null)}
          />
        ) : (
          <Panel className="p-6 text-sm text-suave">
            Iniciá sesión como conductor de salidas para reportar territorios.
          </Panel>
        )}
      </div>
    );

  /* ---------------- pestaña salidas ---------------- */
  return (
    <div>
      <Titulo>Servicio</Titulo>
      {tabs}
      <ResumenSalidasTerritorio
        salidas={delMes}
        nombreDe={nombreDe}
        mes={mes}
        titulo="Territorios realizados este mes"
        puedeAdministrar={puedeAdministrarSalida}
        onEditar={(s) => {
          setEditandoSalida(s);
          setPestana("conductores");
        }}
        onBorrar={(s) => void borrarSalida(s.id)}
      />
      <Panel className="mb-4 p-4">
        {aviso && (
          <p className="mb-3 rounded-xl border border-teal/40 bg-teal/10 px-3 py-2 text-sm text-teal">
            {aviso}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Boton variante="secundario" onClick={() => archivoRef.current?.click()}>
            Subir salida (PDF/JPG)
          </Boton>
              {esConductor && (
            <Boton variante="secundario" onClick={() => setPestana("conductores")}>
              Registrar salida de territorio
            </Boton>
          )}
          <input
            ref={archivoRef}
            type="file"
            accept="application/pdf,image/jpeg,image/jpg,image/png"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void subirArchivoSalida(f);
            }}
          />
        </div>
      </Panel>

      <FormularioSalidas
        participantes={participantes}
        territorios={territorios}
        salidasTerritorio={salidas}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Editor de las manzanas de un territorio                             */
/* ------------------------------------------------------------------ */
function TerritorioEditor({
  territorio,
  onGuardar,
}: {
  territorio: Territorio;
  onGuardar: (t: Territorio) => Promise<void>;
}) {
  const [letras, setLetras] = useState<string[]>(territorio.letras || []);
  const [guardando, setGuardando] = useState(false);

  const alternar = (letra: string) =>
    setLetras((prev) =>
      prev.includes(letra) ? prev.filter((l) => l !== letra) : [...prev, letra].sort(),
    );

  return (
    <div className="rounded-xl border border-linea bg-tarjeta2 p-3">
      <div className="mb-2 flex items-center justify-between">
        <strong className="text-sm">{territorio.numero}</strong>
        <span className="text-[10px] text-suave">
          {ZONAS.find((z) => z.valor === territorio.zona)?.texto}
        </span>
      </div>
      <div className="mb-2 flex flex-wrap gap-1">
        {LETRAS.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => alternar(l)}
            className={cn(
              "h-7 w-7 cursor-pointer rounded border text-xs font-bold",
              letras.includes(l)
                ? "border-teal bg-teal text-fondo"
                : "border-linea text-suave hover:border-suave",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      <Boton
        variante="secundario"
        className="w-full px-2 py-1 text-xs"
        disabled={guardando}
        onClick={async () => {
          setGuardando(true);
          await onGuardar({ ...territorio, letras });
          setGuardando(false);
        }}
      >
        {guardando ? <Loader2 size={13} className="animate-spin" /> : <Pencil size={13} />}
        Guardar
      </Boton>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modal del territorio: cuándo se hizo y qué hay que saber             */
/* ------------------------------------------------------------------ */
function ModalTerritorio({
  territorio,
  estado,
  ultimaVisita,
  fechaCompletado,
  personal,
  onCerrar,
  onGuardar,
}: {
  territorio: Territorio;
  estado: string;
  ultimaVisita: string | null;
  fechaCompletado: string | null;
  /** si es territorio personal, el nombre de quien lo tiene */
  personal?: string | null;
  onCerrar: () => void;
  onGuardar: (
    numero: number,
    texto: string,
    letras: string[],
  ) => Promise<void>;
}) {
  const [texto, setTexto] = useState(territorio.observaciones || "");
  const [letras, setLetras] = useState<string[]>(territorio.letras || []);
  const [guardando, setGuardando] = useState(false);
  const [guardado, setGuardado] = useState(false);

  const alternar = (letra: string) =>
    setLetras((prev) =>
      prev.includes(letra)
        ? prev.filter((l) => l !== letra)
        : [...prev, letra].sort((a, b) => a.localeCompare(b)),
    );

  return (
    <Modal
      titulo={`Territorio ${territorio.numero}`}
      subtitulo={ZONAS.find((z) => z.valor === territorio.zona)?.texto}
      onCerrar={onCerrar}
      className="max-w-lg"
    >
      <div className="flex flex-col gap-4 p-6">
        {personal && (
          <p className="flex items-start gap-2 rounded-xl border border-gold2/40 bg-gold2/10 px-3 py-2 text-sm font-semibold text-gold2">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span>
              Este territorio es <strong>personal de {personal}</strong>. Si se usa en una
              salida, avisale para que no se pisen.
            </span>
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-linea bg-tarjeta2 p-3">
            <p className="mb-2 text-[11px] tracking-widest text-suave uppercase">
              Manzanas
            </p>
            <div className="flex flex-wrap gap-1.5">
              {LETRAS.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => alternar(l)}
                  className={cn(
                    "h-8 w-8 cursor-pointer rounded-lg border-2 text-sm font-bold transition-colors",
                    letras.includes(l)
                      ? "border-teal bg-teal text-fondo"
                      : "border-linea text-suave hover:border-suave",
                  )}
                >
                  {l}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-suave">
              {letras.length
                ? letras.join(", ")
                : "Sin manzanas: tildá las que correspondan"}
            </p>
          </div>
          <div className="rounded-xl border border-linea bg-tarjeta2 p-3">
            <p className="text-[11px] tracking-widest text-suave uppercase">
              Cuándo se hizo
            </p>
            <p className="mt-1 text-sm font-bold">
              {estado === "COMPLETADO" && fechaCompletado
                ? `Completado el ${fechaCorta(fechaCompletado)}`
                : estado === "PENDIENTE"
                  ? "Este mes quedó a medias"
                  : "Este mes todavía no se hizo"}
            </p>
            <p className="mt-0.5 text-xs text-suave">
              {ultimaVisita
                ? `Última vez: ${fechaCorta(ultimaVisita)}`
                : "Nunca se registró como hecho"}
            </p>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] tracking-widest text-suave uppercase">
            Observaciones
          </label>
          <Textarea
            rows={3}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setGuardado(false);
            }}
            placeholder="Ej: la familia de la manzana C no atiende; la esquina de la calle X está cerrada."
          />
          <div className="mt-2 flex items-center justify-end gap-3">
            {guardado && <span className="text-xs text-verde">Guardado</span>}
            <Boton
              disabled={guardando}
              onClick={async () => {
                setGuardando(true);
                await onGuardar(territorio.numero, texto, letras);
                setGuardando(false);
                setGuardado(true);
              }}
            >
              {guardando ? <Loader2 size={15} className="animate-spin" /> : <Pencil size={15} />}
              Guardar cambios
            </Boton>
          </div>
        </div>
      </div>
    </Modal>
  );
}
