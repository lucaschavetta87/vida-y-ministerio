"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Boton, Campo, Etiqueta, Input, Panel, Select, Titulo } from "@/components/ui";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { PERMISOS, hashearClave } from "@/lib/auth";
import type { Participante } from "@/lib/tipos";

interface Usuario {
  id: string;
  nombre: string;
  participante_id: string | null;
  clave_hash: string;
  activo: boolean;
  ultimo_acceso: string | null;
  creado_en: string;
}

export default function PaginaUsuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [permisos, setPermisos] = useState<Record<string, string[]>>({});
  const [participantes, setParticipantes] = useState<Participante[]>([]);
  const [cargando, setCargando] = useState(true);
  const [editando, setEditando] = useState<Usuario | "nuevo" | null>(null);
  const [generando, setGenerando] = useState(false);
  const [credenciales, setCredenciales] = useState<{ nombre: string; clave: string }[] | null>(null);
  const [resetClave, setResetClave] = useState<{ nombre: string; clave: string } | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([
        supabase.from("app_usuarios").select("*").order("nombre"),
        supabase.from("app_usuarios_permisos").select("usuario_id, permiso"),
        supabase.from("participantes").select("*").order("nombre_completo"),
      ]).then(([u, p, pa]) => {
        setUsuarios((u.data as Usuario[]) || []);
        const mapa: Record<string, string[]> = {};
        ((p.data as { usuario_id: string; permiso: string }[]) || []).forEach((x) => {
          mapa[x.usuario_id] = [...(mapa[x.usuario_id] || []), x.permiso];
        });
        setPermisos(mapa);
        setParticipantes((pa.data as Participante[]) || []);
        setCargando(false);
      }),
    [],
  );

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const nombreDe = useCallback(
    (id: string | null) =>
      id ? participantes.find((p) => p.id === id)?.nombre_completo || "—" : "—",
    [participantes],
  );

  const borrar = async (u: Usuario) => {
    if (!window.confirm(`¿Borrar el usuario "${u.nombre}"?`)) return;
    await supabase.from("app_usuarios").delete().eq("id", u.id);
    await cargar();
  };

  const alternarActivo = async (u: Usuario) => {
    await supabase.from("app_usuarios").update({ activo: !u.activo }).eq("id", u.id);
    await cargar();
  };

  const resetearClave = async (u: Usuario) => {
    if (!window.confirm(`¿Resetear la contraseña de "${u.nombre}"?`)) return;
    const clave = String(Math.floor(1000 + Math.random() * 9000));
    const hash = await hashearClave(clave);
    await supabase.from("app_usuarios").update({ clave_hash: hash }).eq("id", u.id);
    setResetClave({ nombre: u.nombre, clave });
  };

  const generarTodos = async () => {
    if (!window.confirm("¿Generar usuarios para todos los participantes sin cuenta?")) return;
    setGenerando(true);
    const res = await fetch("/api/usuarios/generar", { method: "POST" });
    const data = await res.json();
    setGenerando(false);
    if (!res.ok) {
      alert(data.error || "No se pudo generar.");
      return;
    }
    setCredenciales(data.generados || []);
    await cargar();
  };

  const normalizarNombre = (texto: string) =>
    texto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\\u0300-\\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  const ultimos4 = (tel: string | null | undefined) => {
    const digitos = (tel || "").replace(/\\D/g, "");
    if (digitos.length < 4) return "0000";
    return digitos.slice(-4);
  };

  const generarUsuariosPersonales = async () => {
    if (!window.confirm("¿Generar usuarios para todos los participantes sin cuenta?")) return;
    setGenerando(true);
    const existentes = new Set(usuarios.map((u) => u.nombre.toLowerCase()));
    const generados: { nombre: string; clave: string }[] = [];
    for (const p of participantes) {
      if (!p.activo) continue;
      const yaTiene = usuarios.some((u) => u.participante_id === p.id);
      if (yaTiene) continue;
      let base = normalizarNombre(p.nombre_completo);
      if (!base) continue;
      let nombre = base;
      let i = 2;
      while (existentes.has(nombre)) {
        nombre = `${base}${i}`;
        i += 1;
      }
      const clave = ultimos4(p.telefono);
      const hash = await hashearClave(clave);
      const { error } = await supabase.from("app_usuarios").insert({
        nombre,
        participante_id: p.id,
        clave_hash: hash,
        activo: true,
      });
      if (error) continue;
      existentes.add(nombre);
      generados.push({ nombre, clave });
    }
    setGenerando(false);
    setCredenciales(generados);
    await cargar();
  };

  if (cargando)
    return (
      <Panel className="flex items-center justify-center gap-2 p-10 text-sm text-suave">
        <Loader2 size={16} className="animate-spin" /> Cargando usuarios…
      </Panel>
    );

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Titulo>Usuarios</Titulo>
          <p className="mt-1 text-sm text-suave">
            Delegá el acceso a una persona de la congregación y decidí a qué partes
            puede entrar.
          </p>
        </div>
        <div className="flex gap-2">
          <Boton onClick={() => setEditando("nuevo")}>
            <Plus size={16} /> Nuevo usuario
          </Boton>
          <Boton variante="secundario" onClick={generarTodos} disabled={generando}>
            {generando ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />}
            Generar usuarios personales
          </Boton>
        </div>
      </div>

      {usuarios.length === 0 ? (
        <Panel className="p-8 text-center text-sm text-suave">
          Todavía no creaste ningún usuario. Tocá “Nuevo usuario”.
        </Panel>
      ) : (
        <div className="overflow-x-auto pb-4" style={{ WebkitOverflowScrolling: "touch" }}>
          <div className="flex gap-4 min-w-max">
            {[1, 2, 3, 4, 5, 6, null].map((grupoNum) => {
              const usuariosDelGrupo = usuarios.filter((u) => {
                const p = participantes.find((x) => x.id === u.participante_id);
                if (grupoNum === null) return !p || !p.grupo;
                return p?.grupo === grupoNum;
              });
              return (
                <div
                  key={grupoNum === null ? "sin" : `g${grupoNum}`}
                  className="w-80 shrink-0 rounded-2xl border border-linea bg-tarjeta shadow-sm"
                >
                  <div className="rounded-t-2xl border-b border-linea bg-tarjeta2 px-4 py-3">
                    <h3 className="text-sm font-black tracking-wide">
                      {grupoNum === null ? "Sin grupo" : `Grupo ${grupoNum}`}
                    </h3>
                    <p className="text-xs text-suave">
                      {usuariosDelGrupo.length} usuario{usuariosDelGrupo.length !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <div className="flex flex-col gap-3 p-3">
                    {usuariosDelGrupo.length === 0 && (
                      <p className="text-xs text-suave text-center py-4">Sin usuarios</p>
                    )}
                    {usuariosDelGrupo.map((u) => (
                      <div
                        key={u.id}
                        className="rounded-xl border border-linea bg-tarjeta2 p-3"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <UserRound size={15} className="text-suave shrink-0" />
                            <span className="font-bold truncate">{u.nombre}</span>
                          </div>
                          {!u.activo && <Etiqueta tono="rojo">inactivo</Etiqueta>}
                        </div>
                        <div className="text-xs text-suave mb-2">
                          {nombreDe(u.participante_id)}
                        </div>
                        <div className="flex flex-wrap gap-1 mb-2">
                          {(permisos[u.id] || []).map((p) => (
                            <Etiqueta key={p} tono="teal">
                              {PERMISOS.find((x) => x.codigo === p)?.texto || p}
                            </Etiqueta>
                          ))}
                          {!(permisos[u.id] || []).length && (
                            <span className="text-xs text-suave">sin permisos</span>
                          )}
                        </div>
                        <div className="text-xs text-suave mb-2">
                          Último acceso: {u.ultimo_acceso ? new Date(u.ultimo_acceso).toLocaleDateString("es-AR") : "nunca"}
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => alternarActivo(u)}
                            className="cursor-pointer rounded-lg border border-linea px-2.5 py-1.5 text-xs font-semibold text-suave transition-colors hover:border-suave hover:text-teal"
                          >
                            {u.activo ? "Desactivar" : "Activar"}
                          </button>
                          <button
                            onClick={() => resetearClave(u)}
                            className="cursor-pointer rounded-lg border border-linea p-2 text-suave transition-colors hover:border-suave hover:text-teal"
                            title="Resetear contraseña"
                          >
                            <KeyRound size={14} />
                          </button>
                          <button
                            onClick={() => setEditando(u)}
                            className="cursor-pointer rounded-lg border border-linea p-2 text-suave transition-colors hover:border-suave hover:text-teal"
                            title="Editar"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            onClick={() => borrar(u)}
                            className="cursor-pointer rounded-lg border border-linea p-2 text-suave transition-colors hover:border-suave hover:text-rojo"
                            title="Borrar"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}


      {credenciales && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Panel className="max-h-[80vh] w-full max-w-lg overflow-auto p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Usuarios generados</h2>
              <button onClick={() => setCredenciales(null)} className="text-suave hover:text-teal">
                <X size={18} />
              </button>
            </div>
            <p className="mb-3 text-xs text-suave">
              Guardá estas contraseñas ahora; no se pueden volver a ver.
            </p>
            <div className="space-y-2">
              {credenciales.map((c) => (
                <div key={c.nombre} className="flex items-center justify-between rounded-lg border border-linea bg-tarjeta2 px-3 py-2 text-sm">
                  <span className="font-bold">{c.nombre}</span>
                  <span className="font-mono">{c.clave}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {resetClave && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <Panel className="w-full max-w-sm p-6">
            <h2 className="mb-2 text-lg font-bold">Nueva contraseña</h2>
            <p className="mb-3 text-sm">
              Usuario: <strong>{resetClave.nombre}</strong>
            </p>
            <p className="mb-3 font-mono text-2xl">{resetClave.clave}</p>
            <p className="mb-4 text-xs text-suave">Guardála; no se puede volver a ver.</p>
            <Boton onClick={() => setResetClave(null)}>Cerrar</Boton>
          </Panel>
        </div>
      )}

      {editando && (
        <FormularioUsuario
          usuario={editando === "nuevo" ? null : editando}
          participantes={participantes}
          nombresUsados={usuarios
            .filter((u) => u.id !== (editando === "nuevo" ? null : editando.id))
            .map((u) => u.nombre.toLowerCase())}
          permisosIniciales={
            editando === "nuevo" ? [] : permisos[editando.id] || []
          }
          onCerrar={() => setEditando(null)}
          onGuardar={() => {
            setEditando(null);
            void cargar();
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Alta / edición de un usuario                                        */
/* ------------------------------------------------------------------ */
function FormularioUsuario({
  usuario,
  participantes,
  permisosIniciales,
  nombresUsados,
  onCerrar,
  onGuardar,
}: {
  usuario: Usuario | null;
  participantes: Participante[];
  permisosIniciales: string[];
  /** nombres que ya existen, para avisar antes de guardar */
  nombresUsados: string[];
  onCerrar: () => void;
  onGuardar: () => void;
}) {
  const [nombre, setNombre] = useState(usuario?.nombre || "");
  const [participanteId, setParticipanteId] = useState(usuario?.participante_id || "");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);
  const [elegidos, setElegidos] = useState<string[]>(permisosIniciales);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  const alternar = (codigo: string) =>
    setElegidos((prev) =>
      prev.includes(codigo) ? prev.filter((p) => p !== codigo) : [...prev, codigo],
    );

  /** "F. Castro" → "fcastro" */
  const limpiar = (texto: string) =>
    texto
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]/g, "");

  const nombreLimpio = limpiar(nombre);
  const yaExiste = !!nombreLimpio && nombresUsados.includes(nombreLimpio);

  const guardar = async () => {
    setError("");
    if (!nombreLimpio) return setError("Poné un nombre de acceso.");
    if (yaExiste) return setError("Ese nombre de acceso ya está en uso.");
    if (!usuario && clave.length < 4)
      return setError("La contraseña tiene que tener al menos 4 caracteres.");
    if (usuario && clave && clave.length < 4)
      return setError("La contraseña tiene que tener al menos 4 caracteres.");

    setGuardando(true);
    try {
      let id = usuario?.id;
      const claveHash = clave ? await hashearClave(clave) : usuario?.clave_hash;

      if (!id) {
        const { data, error: errorInsert } = await supabase
          .from("app_usuarios")
          .insert({
            nombre: nombreLimpio,
            participante_id: participanteId || null,
            clave_hash: claveHash,
            activo: true,
          })
          .select("id")
          .single();
        if (errorInsert) throw errorInsert;
        id = data.id;
      } else {
        const { error: errorUpdate } = await supabase
          .from("app_usuarios")
          .update({
            nombre: nombreLimpio,
            participante_id: participanteId || null,
            ...(clave ? { clave_hash: claveHash } : {}),
            actualizado_en: new Date().toISOString(),
          })
          .eq("id", id);
        if (errorUpdate) throw errorUpdate;
      }

      await supabase.from("app_usuarios_permisos").delete().eq("usuario_id", id);
      if (elegidos.length) {
        const { error: errorPermisos } = await supabase
          .from("app_usuarios_permisos")
          .insert(elegidos.map((permiso) => ({ usuario_id: id, permiso })));
        if (errorPermisos) throw errorPermisos;
      }

      onGuardar();
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : "";
      const yaDuplicado =
        mensaje.includes("23505") ||
        mensaje.includes("duplicate key") ||
        mensaje.includes("usuarios_nombre_unico") ||
        yaExiste;
      setError(
        yaDuplicado
          ? "Ese nombre de acceso ya está en uso. Editalo o borrá el existente."
          : mensaje || "No se pudo guardar.",
      );
    }
    setGuardando(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm sm:p-8"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-xl rounded-2xl border border-linea bg-tarjeta shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-linea px-6 py-4">
          <h2 className="flex items-center gap-2 text-lg font-black">
            <KeyRound size={18} />
            {usuario ? `Editar ${usuario.nombre}` : "Nuevo usuario"}
          </h2>
          <button onClick={onCerrar} className="cursor-pointer text-suave hover:text-texto">
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-4 p-6">
          <Campo label="Nombre de acceso" hint="Con esto entra al sistema">
            <Input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="ej: fcastro"
              autoComplete="off"
            />
          </Campo>

          <Campo
            label="Delegado a"
            hint="La persona de la congregación que representa"
          >
            <Select
              value={participanteId}
              onChange={(e) => setParticipanteId(e.target.value)}
            >
              <option value="">Sin asignar</option>
              {participantes
                .filter((p) => p.activo !== false)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre_completo}
                  </option>
                ))}
            </Select>
          </Campo>

          <Campo
            label={usuario ? "Nueva contraseña" : "Contraseña"}
            hint={usuario ? "Si la dejás vacía no cambia" : "Mínimo 4 caracteres"}
          >
            <div className="flex gap-2">
              <Input
                type={verClave ? "text" : "password"}
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                placeholder={usuario ? "Dejala vacía para no cambiarla" : "••••"}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setVerClave(!verClave)}
                className="cursor-pointer rounded-xl border border-linea px-3 text-suave transition-colors hover:border-suave hover:text-teal"
                title={verClave ? "Ocultar" : "Ver"}
              >
                {verClave ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </Campo>

          <div>
            <p className="mb-2 text-xs font-bold tracking-widest text-suave uppercase">
              ¿A qué partes puede entrar?
            </p>
            <div className="flex flex-col gap-2">
              {PERMISOS.map((p) => {
                const marcado = elegidos.includes(p.codigo);
                return (
                  <label
                    key={p.codigo}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-2.5 text-sm font-semibold transition-colors",
                      marcado
                        ? "border-teal bg-teal/10 text-teal"
                        : "border-linea text-suave hover:border-suave",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={marcado}
                      onChange={() => alternar(p.codigo)}
                      className="accent-teal"
                    />
                    {p.texto}
                  </label>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] text-suave">
              Si no marcás ninguna, entra pero no ve ninguna sección.
            </p>
          </div>

          {error && (
            <p className="rounded-xl border border-rojo/40 bg-rojo/10 px-3 py-2 text-sm text-rojo">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Boton variante="fantasma" onClick={onCerrar}>
              Cancelar
            </Boton>
            <Boton onClick={guardar} disabled={guardando || yaExiste}>
              {guardando ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}
              Guardar usuario
            </Boton>
          </div>
        </div>
      </div>
    </div>
  );
}
