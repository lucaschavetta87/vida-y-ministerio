"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Boton,
  Campo,
  Etiqueta,
  Panel,
  Select,
  Titulo,
} from "@/components/ui";
import { supabase } from "@/lib/supabase";
import {
  tieneClasificacion,
  textoClasificacion,
  type Grupo,
  type Participante,
} from "@/lib/tipos";
import { cn } from "@/lib/utils";

const GRUPOS = [1, 2, 3, 4, 5, 6, null]; // null = Sin grupo

async function traerDatos() {
  const [g, p] = await Promise.all([
    supabase.from("grupos").select("*").order("numero"),
    supabase.from("participantes").select("*").order("nombre_completo"),
  ]);
  return {
    grupos: (g.data as Grupo[]) || [],
    participantes: (p.data as Participante[]) || [],
    error: (g.error || p.error)?.message || "",
  };
}

export default function PaginaGrupos() {
  const [datos, setDatos] = useState<{
    grupos: Grupo[];
    participantes: Participante[];
    error: string;
  } | null>(null);
  const [guardandoGrupo, setGuardandoGrupo] = useState<Set<number>>(new Set());
  const [guardandoPersona, setGuardandoPersona] = useState<Set<string>>(new Set());
  const [mensaje, setMensaje] = useState<{ texto: string; tipo: "ok" | "error" | "" }>({ texto: "", tipo: "" });

  const [supIds, setSupIds] = useState<Record<number, string | null>>({});
  const [auxIds, setAuxIds] = useState<Record<number, string | null>>({});

  useEffect(() => {
    traerDatos().then((d) => {
      if (d.error) setMensaje({ texto: d.error, tipo: "error" });
      else {
        setDatos(d);
        const sup: Record<number, string | null> = {};
        const aux: Record<number, string | null> = {};
        d.grupos.forEach((g) => {
          sup[g.numero] = g.superintendente_id;
          aux[g.numero] = g.auxiliar_id;
        });
        setSupIds(sup);
        setAuxIds(aux);
      }
    });
  }, []);

  const grupos = useMemo(() => datos?.grupos ?? [], [datos]);
  const participantes = useMemo(() => datos?.participantes ?? [], [datos]);

  const mapaGrupos = useMemo(
    () =>
      grupos.reduce<Record<number, Grupo>>((acc, g) => {
        acc[g.numero] = g;
        return acc;
      }, {}),
    [grupos],
  );

  const ancianos = useMemo(
    () => participantes.filter((p) => p.activo && tieneClasificacion(p, "ANCIANO")),
    [participantes],
  );
  const siervos = useMemo(
    () =>
      participantes.filter(
        (p) => p.activo && tieneClasificacion(p, "SIERVO_MINISTERIAL"),
      ),
    [participantes],
  );

  const porGrupo = useMemo(() => {
    const mapa: Record<string, Participante[]> = {};
    for (const n of GRUPOS) {
      mapa[n === null ? "sin" : String(n)] = [];
    }
    participantes.forEach((p) => {
      const key = p.grupo ? String(p.grupo) : "sin";
      if (!mapa[key]) mapa[key] = [];
      mapa[key].push(p);
    });
    return mapa;
  }, [participantes]);

  const nombreDe = (id: string | null) =>
    id ? participantes.find((p) => p.id === id)?.nombre_completo || "—" : "—";

  if (!datos) return <Panel className="p-10 text-center">Cargando grupos…</Panel>;

  const cambiarSup = (numero: number, id: string | null) =>
    setSupIds((prev) => ({ ...prev, [numero]: id }));

  const cambiarAux = (numero: number, id: string | null) =>
    setAuxIds((prev) => ({ ...prev, [numero]: id }));

  const guardarGrupo = async (numero: number) => {
    setGuardandoGrupo((s) => new Set([...s, numero]));
    const g = mapaGrupos[numero];
    if (!g) return;
    const { error } = await supabase
      .from("grupos")
      .update({
        superintendente_id: supIds[numero],
        auxiliar_id: auxIds[numero],
        actualizado_en: new Date().toISOString(),
      })
      .eq("numero", numero);
    setGuardandoGrupo((s) => {
      const n = new Set(s);
      n.delete(numero);
      return n;
    });
    if (error) {
      setMensaje({ texto: error.message, tipo: "error" });
    } else {
      setMensaje({ texto: `Grupo ${numero} guardado`, tipo: "ok" });
      await traerDatos().then((d) => {
        setDatos(d);
        const sup: Record<number, string | null> = {};
        const aux: Record<number, string | null> = {};
        d.grupos.forEach((x) => {
          sup[x.numero] = x.superintendente_id;
          aux[x.numero] = x.auxiliar_id;
        });
        setSupIds(sup);
        setAuxIds(aux);
      });
    }
  };

  const cambiarGrupoPersona = async (id: string, grupo: number | null) => {
    setGuardandoPersona((s) => new Set([...s, id]));
    const { error } = await supabase
      .from("participantes")
      .update({ grupo })
      .eq("id", id);
    setGuardandoPersona((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    if (error) {
      setMensaje({ texto: error.message, tipo: "error" });
    } else {
      setMensaje({ texto: "Participante actualizado", tipo: "ok" });
      await traerDatos().then((d) => setDatos(d));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Titulo>Grupos de Predicación</Titulo>
        <p className="mt-1 text-sm text-suave">
          Asigná cada persona a uno de los 6 grupos. Arrastrá o seleccioná el grupo en cada tarjeta.
        </p>
      </div>

      {mensaje.texto && (
        <p className={cn(
          "rounded-xl border px-3 py-2 text-sm",
          mensaje.tipo === "ok"
            ? "border-teal/40 bg-teal/10 text-teal"
            : "border-rojo/40 bg-rojo/10 text-rojo",
        )}>
          {mensaje.texto}
        </p>
      )}

      <div className="overflow-x-auto pb-4" style={{ WebkitOverflowScrolling: "touch" }}>
        <div className="flex gap-4 min-w-max">
          {GRUPOS.map((numero) => {
            const key = numero === null ? "sin" : String(numero);
            const g = numero !== null ? mapaGrupos[numero] : null;
            const miembros = porGrupo[key] || [];
            return (
              <div
                key={key}
                className="w-72 shrink-0 rounded-2xl border border-linea bg-tarjeta shadow-sm"
              >
                <div className="rounded-t-2xl border-b border-linea bg-tarjeta2 px-4 py-3">
                  <h3 className="text-sm font-black tracking-wide">
                    {numero === null ? "Sin grupo" : `Grupo ${numero}`}
                  </h3>
                  <p className="text-xs text-suave">{miembros.length} persona{miembros.length !== 1 ? "s" : ""}</p>
                </div>

                {numero !== null && (
                  <div className="border-b border-linea px-4 py-3 space-y-2">
                    <Campo label="Superintendente (anciano)">
                      <Select
                        value={supIds[numero] ?? ""}
                        disabled={guardandoGrupo.has(numero)}
                        onChange={(e) => cambiarSup(numero, e.target.value || null)}
                      >
                        <option value="">Elegir anciano…</option>
                        {ancianos.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.nombre_completo}
                          </option>
                        ))}
                      </Select>
                    </Campo>
                    <Campo label="Auxiliar (siervo ministerial)">
                      <Select
                        value={auxIds[numero] ?? ""}
                        disabled={guardandoGrupo.has(numero)}
                        onChange={(e) => cambiarAux(numero, e.target.value || null)}
                      >
                        <option value="">Elegir siervo…</option>
                        {siervos.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nombre_completo}
                          </option>
                        ))}
                      </Select>
                    </Campo>
                    <div className="text-xs text-suave">
                      Superintendente: <span className="font-semibold">{nombreDe(g?.superintendente_id ?? null)}</span>
                      <br />
                      Auxiliar: <span className="font-semibold">{nombreDe(g?.auxiliar_id ?? null)}</span>
                    </div>
                    <Boton
                      onClick={() => guardarGrupo(numero)}
                      disabled={guardandoGrupo.has(numero)}
                      variante="secundario"
                      className="w-full"
                    >
                      {guardandoGrupo.has(numero) ? "Guardando…" : `Guardar grupo ${numero}`}
                    </Boton>
                  </div>
                )}

                <div className="flex flex-col gap-2 p-3">
                  {miembros.length === 0 && (
                    <p className="text-xs text-suave text-center py-4">Sin personas</p>
                  )}
                  {miembros.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-linea bg-tarjeta2 px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          {p.nombre_completo}
                        </span>
                        {guardandoPersona.has(p.id) && (
                          <span className="text-xs text-teal animate-pulse">…</span>
                        )}
                      </div>
                      <div className="mt-1.5">
                        <Select
                          value={String(p.grupo ?? "")}
                          disabled={guardandoPersona.has(p.id)}
                          onChange={(e) =>
                            cambiarGrupoPersona(
                              p.id,
                              e.target.value === "" ? null : Number(e.target.value),
                            )
                          }
                          className="text-xs"
                        >
                          <option value="">Sin grupo</option>
                          {[1, 2, 3, 4, 5, 6].map((n) => (
                            <option key={n} value={n}>
                              Grupo {n}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Link href="/" className="text-teal hover:underline">
        ← Volver al inicio
      </Link>
    </div>
  );
}
