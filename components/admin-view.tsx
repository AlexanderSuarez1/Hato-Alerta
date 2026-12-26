'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { Bell, KeyRound, LogOut, Mail, Plus, Trash2, UserPlus } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'

interface PerfilItem {
  id: string
  nombre: string
  email: string | null
  rol: string
  activo: boolean
}

interface FincaAdmin {
  id: string
  nombre: string
  propietario_id: string
  plan: string
  limite_animales: number
  activa: boolean
  created_at: string
  animales_count: number
  perfiles: PerfilItem[]
}

const PLANES: { valor: string; etiqueta: string; limite: number }[] = [
  { valor: 'trial', etiqueta: 'Trial (50)', limite: 50 },
  { valor: 'basico', etiqueta: 'Básico (100)', limite: 100 },
  { valor: 'pro', etiqueta: 'Pro (300)', limite: 300 },
]

const ETIQUETA_ROL: Record<string, string> = {
  super_admin: 'Admin',
  propietario: 'Propietario',
  mayordomo: 'Mayordomo',
}

function FilaUsuario({
  perfil,
  esPropietarioPrincipal,
  onEliminado,
}: {
  perfil: PerfilItem
  esPropietarioPrincipal: boolean
  onEliminado: (usuarioId: string) => void
}) {
  const [enviandoCorreo, setEnviandoCorreo] = useState(false)
  const [editandoClave, setEditandoClave] = useState(false)
  const [nuevaClave, setNuevaClave] = useState('')
  const [guardandoClave, setGuardandoClave] = useState(false)
  const [confirmandoEliminar, setConfirmandoEliminar] = useState(false)
  const [eliminando, setEliminando] = useState(false)

  const puedeEliminar = !esPropietarioPrincipal && perfil.rol !== 'super_admin'

  async function enviarRecuperacion() {
    setEnviandoCorreo(true)
    try {
      const res = await fetch(`/api/miepoleo/usuarios/${perfil.id}/recuperar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: 'correo' }),
      })
      const data = (await res.json()) as { mensaje?: string; error?: string }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo enviar el correo de recuperación.')
        return
      }
      toast.success(data.mensaje ?? `Correo enviado a ${perfil.nombre}`)
    } catch {
      toast.error('Error de conexión al enviar recuperación.')
    } finally {
      setEnviandoCorreo(false)
    }
  }

  async function guardarClaveManual(e: FormEvent) {
    e.preventDefault()
    if (nuevaClave.length < 6) {
      toast.error('La contraseña debe tener al menos 6 caracteres.')
      return
    }
    setGuardandoClave(true)
    try {
      const res = await fetch(`/api/miepoleo/usuarios/${perfil.id}/recuperar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: 'manual', password: nuevaClave }),
      })
      const data = (await res.json()) as { mensaje?: string; error?: string }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo cambiar la contraseña.')
        return
      }
      toast.success(data.mensaje ?? `Contraseña actualizada para ${perfil.nombre}`)
      setNuevaClave('')
      setEditandoClave(false)
    } catch {
      toast.error('Error de conexión al cambiar la contraseña.')
    } finally {
      setGuardandoClave(false)
    }
  }

  async function eliminarUsuario() {
    setEliminando(true)
    try {
      const res = await fetch(`/api/miepoleo/usuarios/${perfil.id}`, {
        method: 'DELETE',
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo eliminar el usuario.')
        return
      }
      toast.success(`Usuario ${perfil.nombre} eliminado`)
      onEliminado(perfil.id)
    } catch {
      toast.error('Error de conexión al eliminar el usuario.')
    } finally {
      setEliminando(false)
      setConfirmandoEliminar(false)
    }
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border px-3 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-base font-semibold">{perfil.nombre}</p>
          {perfil.email && (
            <p className="truncate text-sm text-muted-foreground">{perfil.email}</p>
          )}
        </div>
        <span className="text-sm font-bold text-muted-foreground">
          {ETIQUETA_ROL[perfil.rol] ?? perfil.rol}
          {!perfil.activo ? ' · Inactivo' : ''}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={enviandoCorreo}
          onClick={enviarRecuperacion}
          className="h-9 gap-1.5 px-3 text-xs font-bold"
        >
          <Mail className="size-3.5" aria-hidden />
          {enviandoCorreo ? 'Enviando…' : 'Enviar recuperación'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setEditandoClave((prev) => !prev)
            setConfirmandoEliminar(false)
          }}
          className="h-9 gap-1.5 px-3 text-xs font-bold"
        >
          <KeyRound className="size-3.5" aria-hidden />
          Cambiar clave
        </Button>
        {puedeEliminar && !confirmandoEliminar && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirmandoEliminar(true)
              setEditandoClave(false)
            }}
            className="h-9 gap-1.5 border-destructive/40 px-3 text-xs font-bold text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-3.5" aria-hidden />
            Eliminar
          </Button>
        )}
      </div>

      {editandoClave && (
        <form
          onSubmit={guardarClaveManual}
          className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 p-2"
        >
          <Input
            type="password"
            minLength={6}
            value={nuevaClave}
            onChange={(e) => setNuevaClave(e.target.value)}
            placeholder="Nueva clave (mín. 6)"
            required
            className="h-9 min-w-44 flex-1 rounded-lg bg-background text-sm"
          />
          <Button type="submit" disabled={guardandoClave} className="h-9 text-xs font-bold">
            {guardandoClave ? 'Guardando…' : 'Guardar'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setEditandoClave(false)
              setNuevaClave('')
            }}
            className="h-9 text-xs font-bold"
          >
            Cancelar
          </Button>
        </form>
      )}

      {confirmandoEliminar && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-2">
          <p className="text-xs font-semibold text-destructive">
            ¿Eliminar la cuenta de {perfil.nombre}?
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={eliminando}
              onClick={eliminarUsuario}
              className="h-8 px-3 text-xs font-bold"
            >
              {eliminando ? 'Eliminando…' : 'Confirmar'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmandoEliminar(false)}
              className="h-8 bg-background px-3 text-xs font-bold"
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

function FormUsuarioFinca({
  fincaId,
  onCreado,
  onCancelar,
}: {
  fincaId: string
  onCreado: (perfil: PerfilItem) => void
  onCancelar: () => void
}) {
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rol, setRol] = useState<'mayordomo' | 'propietario'>('mayordomo')
  const [guardando, setGuardando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (guardando) return
    setGuardando(true)
    try {
      const res = await fetch('/api/miepoleo/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fincaId, nombre, email, password, rol }),
      })
      const data = (await res.json()) as { perfil?: PerfilItem; error?: string }
      if (!res.ok || !data.perfil) {
        toast.error(data.error ?? 'No se pudo crear el usuario.')
        return
      }
      toast.success(`Usuario ${data.perfil.nombre} creado`)
      onCreado(data.perfil)
    } catch {
      toast.error('Error de conexión al crear el usuario.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form
      onSubmit={enviar}
      className="flex flex-col gap-3 rounded-xl border bg-background p-4"
    >
      <p className="text-base font-bold">Agregar usuario a esta finca</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input
          placeholder="Nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
          className="h-12 rounded-xl text-base"
        />
        <Select
          value={rol}
          onValueChange={(v) => {
            if (v === 'mayordomo' || v === 'propietario') setRol(v)
          }}
        >
          <SelectTrigger className="h-12 w-full rounded-xl text-base data-[size=default]:h-12">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="mayordomo">Mayordomo</SelectItem>
            <SelectItem value="propietario">Propietario</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="email"
          placeholder="Correo"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="h-12 rounded-xl text-base"
        />
        <Input
          type="password"
          placeholder="Contraseña (mín. 6)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
          className="h-12 rounded-xl text-base"
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={guardando} className="h-11 font-bold">
          {guardando ? 'Guardando…' : 'Crear usuario'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancelar}
          className="h-11 font-bold"
        >
          Cancelar
        </Button>
      </div>
    </form>
  )
}

function TarjetaFinca({
  finca,
  onActualizar,
  onEliminada,
  onUsuarioCreado,
  onUsuarioEliminado,
}: {
  finca: FincaAdmin
  onActualizar: (actualizada: Partial<FincaAdmin> & { id: string }) => void
  onEliminada: (fincaId: string) => void
  onUsuarioCreado: (fincaId: string, perfil: PerfilItem) => void
  onUsuarioEliminado: (fincaId: string, usuarioId: string) => void
}) {
  const [plan, setPlan] = useState(finca.plan)
  const [limite, setLimite] = useState(String(finca.limite_animales))
  const [guardandoPlan, setGuardandoPlan] = useState(false)
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const [agregandoUsuario, setAgregandoUsuario] = useState(false)
  const [confirmandoEliminarFinca, setConfirmandoEliminarFinca] = useState(false)
  const [eliminandoFinca, setEliminandoFinca] = useState(false)

  useEffect(() => {
    setPlan(finca.plan)
    setLimite(String(finca.limite_animales))
  }, [finca.plan, finca.limite_animales])

  async function guardarPlan() {
    const limiteNum = Number(limite)
    if (!Number.isInteger(limiteNum) || limiteNum < 1) {
      toast.error('El límite debe ser un número entero mayor o igual a 1.')
      return
    }
    setGuardandoPlan(true)
    try {
      const res = await fetch(`/api/miepoleo/fincas/${finca.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, limite_animales: limiteNum }),
      })
      const data = (await res.json()) as {
        finca?: Pick<FincaAdmin, 'id' | 'plan' | 'limite_animales' | 'activa'>
        error?: string
      }
      if (!res.ok || !data.finca) {
        toast.error(data.error ?? 'No se pudo actualizar el plan.')
        return
      }
      onActualizar(data.finca)
      toast.success(`Plan actualizado en ${finca.nombre}`)
    } catch {
      toast.error('Error de conexión al actualizar el plan.')
    } finally {
      setGuardandoPlan(false)
    }
  }

  async function alternarEstado() {
    setCambiandoEstado(true)
    try {
      const res = await fetch(`/api/miepoleo/fincas/${finca.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activa: !finca.activa }),
      })
      const data = (await res.json()) as {
        finca?: Pick<FincaAdmin, 'id' | 'plan' | 'limite_animales' | 'activa'>
        error?: string
      }
      if (!res.ok || !data.finca) {
        toast.error(data.error ?? 'No se pudo cambiar el estado de la finca.')
        return
      }
      onActualizar(data.finca)
      toast.success(
        data.finca.activa
          ? `${finca.nombre} reactivada`
          : `${finca.nombre} suspendida`,
      )
    } catch {
      toast.error('Error de conexión al cambiar el estado.')
    } finally {
      setCambiandoEstado(false)
    }
  }

  async function eliminarFinca() {
    setEliminandoFinca(true)
    try {
      const res = await fetch(`/api/miepoleo/fincas/${finca.id}`, {
        method: 'DELETE',
      })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo eliminar la finca.')
        return
      }
      toast.success(`Finca ${finca.nombre} eliminada`)
      onEliminada(finca.id)
    } catch {
      toast.error('Error de conexión al eliminar la finca.')
    } finally {
      setEliminandoFinca(false)
      setConfirmandoEliminarFinca(false)
    }
  }

  return (
    <article className="flex flex-col gap-4 rounded-2xl border-2 bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-heading text-2xl font-bold">{finca.nombre}</h3>
            <Badge
              className={cn(
                'h-7 px-3 text-sm font-bold',
                finca.activa
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-destructive/15 text-destructive',
              )}
            >
              {finca.activa ? 'Activa' : 'Suspendida'}
            </Badge>
          </div>
          <p className="mt-1 text-base font-semibold text-muted-foreground">
            {finca.animales_count} / {finca.limite_animales} animales · Plan{' '}
            {finca.plan}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={finca.activa ? 'secondary' : 'default'}
            disabled={cambiandoEstado}
            onClick={alternarEstado}
            className="h-11 font-bold"
          >
            {cambiandoEstado
              ? 'Guardando…'
              : finca.activa
                ? 'Suspender finca'
                : 'Activar finca'}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => setConfirmandoEliminarFinca((prev) => !prev)}
            className="h-11 gap-1.5 border-destructive/40 font-bold text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 className="size-4" aria-hidden />
            Eliminar finca
          </Button>
        </div>
      </div>

      {confirmandoEliminarFinca && (
        <div className="flex flex-col gap-3 rounded-xl border-2 border-destructive/50 bg-destructive/10 p-4">
          <p className="text-sm font-semibold text-destructive">
            Esta acción es permanente: eliminará {finca.nombre}, sus{' '}
            {finca.animales_count} animales, todo su historial y las cuentas de
            usuario asociadas.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={eliminandoFinca}
              onClick={eliminarFinca}
              className="h-10 font-bold"
            >
              {eliminandoFinca ? 'Eliminando…' : 'Sí, eliminar finca'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmandoEliminarFinca(false)}
              className="h-10 bg-background font-bold"
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 rounded-xl bg-muted/50 p-3">
        <div className="flex min-w-36 flex-1 flex-col gap-1">
          <Label htmlFor={`plan-${finca.id}`} className="text-sm font-bold">
            Plan
          </Label>
          <Select
            value={plan}
            onValueChange={(v) => {
              if (!v) return
              setPlan(v)
              const encontrado = PLANES.find((p) => p.valor === v)
              if (encontrado) setLimite(String(encontrado.limite))
            }}
          >
            <SelectTrigger
              id={`plan-${finca.id}`}
              className="h-11 w-full rounded-xl bg-background text-base data-[size=default]:h-11"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PLANES.map((p) => (
                <SelectItem key={p.valor} value={p.valor}>
                  {p.etiqueta}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex w-32 flex-col gap-1">
          <Label htmlFor={`limite-${finca.id}`} className="text-sm font-bold">
            Límite
          </Label>
          <Input
            id={`limite-${finca.id}`}
            type="number"
            min={1}
            step={1}
            value={limite}
            onChange={(e) => setLimite(e.target.value)}
            className="h-11 rounded-xl bg-background text-base"
          />
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={guardandoPlan}
          onClick={guardarPlan}
          className="h-11 font-bold"
        >
          {guardandoPlan ? 'Guardando…' : 'Guardar plan'}
        </Button>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-bold">Usuarios ({finca.perfiles.length})</p>
          {!agregandoUsuario && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setAgregandoUsuario(true)}
              className="h-10 gap-2 text-sm font-bold"
            >
              <UserPlus className="size-4" aria-hidden />
              Agregar usuario
            </Button>
          )}
        </div>
        {finca.perfiles.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin usuarios asociados.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {finca.perfiles.map((p) => (
              <FilaUsuario
                key={p.id}
                perfil={p}
                esPropietarioPrincipal={p.id === finca.propietario_id}
                onEliminado={(usuarioId) => onUsuarioEliminado(finca.id, usuarioId)}
              />
            ))}
          </ul>
        )}
        {agregandoUsuario && (
          <FormUsuarioFinca
            fincaId={finca.id}
            onCreado={(perfil) => {
              onUsuarioCreado(finca.id, perfil)
              setAgregandoUsuario(false)
            }}
            onCancelar={() => setAgregandoUsuario(false)}
          />
        )}
      </div>
    </article>
  )
}

export function AdminView({ adminNombre }: { adminNombre: string }) {
  const { salir } = useHato()
  const router = useRouter()
  const [fincas, setFincas] = useState<FincaAdmin[]>([])
  const [cargando, setCargando] = useState(true)
  const [nombreFinca, setNombreFinca] = useState('')
  const [nombrePropietario, setNombrePropietario] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [plan, setPlan] = useState('trial')
  const [limiteAnimales, setLimiteAnimales] = useState('50')
  const [creando, setCreando] = useState(false)
  const [despachando, setDespachando] = useState(false)

  async function despacharAvisos() {
    if (despachando) return
    setDespachando(true)
    try {
      const res = await fetch('/api/miepoleo/enviar-alertas', { method: 'POST' })
      const data = (await res.json().catch(() => ({}))) as {
        fincasNotificadas?: number
        enviosExitosos?: number
        suscripcionesLimpiadas?: number
        error?: string
      }
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudieron despachar las alertas.')
        return
      }
      const fincasCount = data.fincasNotificadas ?? 0
      const envios = data.enviosExitosos ?? 0
      const limpiadas = data.suscripcionesLimpiadas ?? 0
      toast.success(
        `Avisos despachados: ${fincasCount} ${fincasCount === 1 ? 'finca' : 'fincas'} · ${envios} ${envios === 1 ? 'dispositivo' : 'dispositivos'}${limpiadas > 0 ? ` · ${limpiadas} expiradas limpiadas` : ''}`,
      )
    } catch {
      toast.error('Error de conexión al despachar alertas.')
    } finally {
      setDespachando(false)
    }
  }

  const cargarFincas = useCallback(async () => {
    setCargando(true)
    try {
      const res = await fetch('/api/miepoleo/fincas')
      const data = (await res.json()) as { fincas?: FincaAdmin[]; error?: string }
      if (!res.ok || !data.fincas) {
        toast.error(data.error ?? 'No se pudieron cargar las fincas.')
        return
      }
      setFincas(data.fincas)
    } catch {
      toast.error('Error de conexión al cargar las fincas.')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => {
    void cargarFincas()
  }, [cargarFincas])

  async function crearFinca(e: FormEvent) {
    e.preventDefault()
    if (creando) return
    const limite = Number(limiteAnimales)
    if (!Number.isInteger(limite) || limite < 1) {
      toast.error('El límite de animales debe ser un entero mayor o igual a 1.')
      return
    }
    setCreando(true)
    try {
      const res = await fetch('/api/miepoleo/fincas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombreFinca,
          nombrePropietario,
          email,
          password,
          plan,
          limiteAnimales: limite,
        }),
      })
      const data = (await res.json()) as { finca?: FincaAdmin; error?: string }
      if (!res.ok || !data.finca) {
        toast.error(data.error ?? 'No se pudo crear la finca.')
        return
      }
      setFincas((prev) => [data.finca!, ...prev])
      setNombreFinca('')
      setNombrePropietario('')
      setEmail('')
      setPassword('')
      setPlan('trial')
      setLimiteAnimales('50')
      toast.success(`Finca ${data.finca.nombre} creada`)
    } catch {
      toast.error('Error de conexión al crear la finca.')
    } finally {
      setCreando(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="sticky top-0 z-20 bg-primary px-4 py-3 text-primary-foreground">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="font-heading text-2xl font-bold tracking-tight">
              Panel de Administración
            </h1>
            <p className="text-sm opacity-90">{adminNombre}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              await salir()
              router.replace('/login')
              router.refresh()
            }}
            className="flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-primary-foreground/15"
          >
            Cerrar sesión
            <LogOut className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col gap-8 px-4 py-6">
        <section
          aria-labelledby="alertas-diarias"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 bg-card p-4"
        >
          <div>
            <h2 id="alertas-diarias" className="font-heading text-xl font-bold">
              Alertas diarias
            </h2>
            <p className="text-sm text-muted-foreground">
              Envía los avisos vencidos y próximos a los dispositivos suscritos.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            disabled={despachando}
            onClick={() => void despacharAvisos()}
            className="h-11 gap-2 rounded-xl font-bold"
          >
            <Bell className="size-4" aria-hidden />
            {despachando ? 'Enviando…' : 'Despachar avisos ahora'}
          </Button>
        </section>

        <section
          aria-labelledby="nueva-finca"
          className="flex flex-col gap-4 rounded-2xl border-2 bg-card p-5"
        >
          <h2 id="nueva-finca" className="font-heading text-2xl font-bold">
            Nueva finca + propietario
          </h2>
          <form onSubmit={crearFinca} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nombreFinca" className="text-base font-bold">
                Nombre de la finca
              </Label>
              <Input
                id="nombreFinca"
                value={nombreFinca}
                onChange={(e) => setNombreFinca(e.target.value)}
                required
                placeholder="Ej. Hacienda El Roble"
                className="h-12 rounded-xl text-base"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="nombrePropietario" className="text-base font-bold">
                Nombre del propietario
              </Label>
              <Input
                id="nombrePropietario"
                value={nombrePropietario}
                onChange={(e) => setNombrePropietario(e.target.value)}
                required
                placeholder="Ej. Carlos Gómez"
                className="h-12 rounded-xl text-base"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="emailPropietario" className="text-base font-bold">
                Correo del propietario
              </Label>
              <Input
                id="emailPropietario"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="propietario@finca.com"
                className="h-12 rounded-xl text-base"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="passwordPropietario" className="text-base font-bold">
                Contraseña inicial
              </Label>
              <Input
                id="passwordPropietario"
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="Mínimo 6 caracteres"
                className="h-12 rounded-xl text-base"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="planNuevo" className="text-base font-bold">
                Plan
              </Label>
              <Select
                value={plan}
                onValueChange={(v) => {
                  if (!v) return
                  setPlan(v)
                  const encontrado = PLANES.find((p) => p.valor === v)
                  if (encontrado) setLimiteAnimales(String(encontrado.limite))
                }}
              >
                <SelectTrigger
                  id="planNuevo"
                  className="h-12 w-full rounded-xl text-base data-[size=default]:h-12"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PLANES.map((p) => (
                    <SelectItem key={p.valor} value={p.valor}>
                      {p.etiqueta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="limiteNuevo" className="text-base font-bold">
                Límite de animales
              </Label>
              <Input
                id="limiteNuevo"
                type="number"
                min={1}
                step={1}
                value={limiteAnimales}
                onChange={(e) => setLimiteAnimales(e.target.value)}
                required
                className="h-12 rounded-xl text-base"
              />
            </div>
            <div className="sm:col-span-2">
              <Button
                type="submit"
                disabled={creando}
                className="h-14 w-full gap-2 rounded-2xl text-lg font-bold"
              >
                <Plus className="size-5" aria-hidden />
                {creando ? 'Creando finca…' : 'Crear finca'}
              </Button>
            </div>
          </form>
        </section>

        <section aria-labelledby="lista-fincas" className="flex flex-col gap-4">
          <h2 id="lista-fincas" className="font-heading text-2xl font-bold">
            Fincas registradas ({fincas.length})
          </h2>
          {cargando ? (
            <p className="text-lg text-muted-foreground">Cargando fincas…</p>
          ) : fincas.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed p-8 text-center text-lg text-muted-foreground">
              Todavía no hay fincas registradas.
            </p>
          ) : (
            <div className="flex flex-col gap-4">
              {fincas.map((finca) => (
                <TarjetaFinca
                  key={finca.id}
                  finca={finca}
                  onActualizar={(actualizada) =>
                    setFincas((prev) =>
                      prev.map((f) =>
                        f.id === actualizada.id ? { ...f, ...actualizada } : f,
                      ),
                    )
                  }
                  onEliminada={(fincaId) =>
                    setFincas((prev) => prev.filter((f) => f.id !== fincaId))
                  }
                  onUsuarioCreado={(fincaId, perfil) =>
                    setFincas((prev) =>
                      prev.map((f) =>
                        f.id === fincaId
                          ? { ...f, perfiles: [...f.perfiles, perfil] }
                          : f,
                      ),
                    )
                  }
                  onUsuarioEliminado={(fincaId, usuarioId) =>
                    setFincas((prev) =>
                      prev.map((f) =>
                        f.id === fincaId
                          ? {
                              ...f,
                              perfiles: f.perfiles.filter((p) => p.id !== usuarioId),
                            }
                          : f,
                      ),
                    )
                  }
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
