'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Clock,
  CloudOff,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { AlertaItem, textoRelativo } from '@/components/alerta-item'
import { EstadoBadge } from '@/components/estado-badge'
import { EventoForm } from '@/components/evento-form'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { diasEntre, formatearFecha } from '@/lib/fechas'
import {
  diasAbiertos,
  enRiesgo,
  nivelAlerta,
  ordenarAlertas,
  proximaAlerta,
  siguientePaso,
} from '@/lib/rules'
import { useHato } from '@/lib/store'
import {
  MOTIVOS_BAJA,
  RAZAS,
  type Animal,
  type Evento,
  type MotivoBaja,
  type TipoEvento,
} from '@/lib/types'
import { cn } from '@/lib/utils'
import {
  etiquetaVaca,
  MENSAJE_DETALLE,
  OPCIONES_DETALLE,
  validarVaca,
} from '@/lib/validacion'

const TIPOS: TipoEvento[] = ['Parto', 'Celo', 'Servicio', 'Tacto']

function textoProximo(tipo: string, dias: number): string {
  if (dias >= 2) return `Próximo: ${tipo} en ${dias} días`
  return `Próximo: ${tipo} · ${textoRelativo(dias).toLowerCase()}`
}

function FormEditarVaca({
  animal,
  animales,
  onGuardar,
  onCancelar,
}: {
  animal: Animal
  animales: Animal[]
  onGuardar: (v: {
    numero: string
    nombre: string
    raza: string
    edad: number
  }) => Promise<{ ok: true; pendienteAprobacion?: boolean } | { ok: false; error: string }>
  onCancelar: () => void
}) {
  const [numero, setNumero] = useState(animal.numero)
  const [nombre, setNombre] = useState(animal.nombre)
  const [raza, setRaza] = useState(animal.raza)
  const [edad, setEdad] = useState(String(animal.edad))
  const [guardando, setGuardando] = useState(false)

  const errores = validarVaca({ numero, nombre, raza, edad }, animales, animal.id)
  const valido = Object.keys(errores).length === 0

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!valido || guardando) return
    setGuardando(true)
    const resultado = await onGuardar({
      numero,
      nombre,
      raza,
      edad: Number(edad),
    })
    setGuardando(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(
      resultado.pendienteAprobacion
        ? 'Enviado al propietario para confirmación'
        : 'Datos de la vaca actualizados',
    )
    onCancelar()
  }

  return (
    <form
      onSubmit={enviar}
      noValidate
      className="flex flex-col gap-4 rounded-2xl border-2 bg-card p-4"
    >
      <h3 className="font-heading text-xl font-bold">Editar vaca</h3>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="edit-numero" className="text-base font-bold">
          Número
        </Label>
        <Input
          id="edit-numero"
          value={numero}
          onChange={(e) => setNumero(e.target.value)}
          className="h-12 rounded-xl text-base"
        />
        {errores.numero && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {errores.numero}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="edit-nombre" className="text-base font-bold">
          Nombre
        </Label>
        <Input
          id="edit-nombre"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          className="h-12 rounded-xl text-base"
        />
        {errores.nombre && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {errores.nombre}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="edit-raza" className="text-base font-bold">
          Raza
        </Label>
        <Select
          value={raza}
          onValueChange={(v) => {
            if (v) setRaza(v)
          }}
        >
          <SelectTrigger
            id="edit-raza"
            className="h-12 w-full rounded-xl text-base data-[size=default]:h-12"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RAZAS.map((r) => (
              <SelectItem key={r} value={r} className="text-base">
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errores.raza && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {errores.raza}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="edit-edad" className="text-base font-bold">
          Edad (años)
        </Label>
        <Input
          id="edit-edad"
          type="number"
          min={1}
          max={20}
          step={1}
          value={edad}
          onChange={(e) => setEdad(e.target.value)}
          className="h-12 rounded-xl text-base"
        />
        {errores.edad && (
          <p role="alert" className="text-sm font-semibold text-destructive">
            {errores.edad}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={!valido || guardando}
          className="h-12 flex-1 rounded-xl text-base font-bold"
        >
          {guardando ? 'Guardando…' : 'Guardar cambios'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancelar}
          className="h-12 rounded-xl text-base font-bold"
        >
          Cancelar
        </Button>
      </div>
    </form>
  )
}

function ItemEvento({
  evento,
  hoy,
  permiteEditar,
  permiteEliminar,
  esMayordomo,
  onEditar,
  onEliminar,
}: {
  evento: Evento
  hoy: string
  permiteEditar: boolean
  permiteEliminar: boolean
  esMayordomo: boolean
  onEditar: (
    eventoId: string,
    cambios: { fecha: string; detalle: string },
  ) => Promise<{ ok: true; pendienteAprobacion?: boolean } | { ok: false; error: string }>
  onEliminar: (eventoId: string) => Promise<{ ok: true } | { ok: false; error: string }>
}) {
  const [editando, setEditando] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [fecha, setFecha] = useState(evento.fecha)
  const [detalle, setDetalle] = useState(evento.detalle)
  const [error, setError] = useState<string | null>(null)
  const [procesando, setProcesando] = useState(false)

  const opciones = OPCIONES_DETALLE[evento.tipo]

  async function guardarEdicion(e: FormEvent) {
    e.preventDefault()
    if (procesando) return
    if (!fecha) {
      setError('Indique la fecha')
      return
    }
    if (fecha > hoy) {
      setError('La fecha no puede ser futura')
      return
    }
    if (opciones && !opciones.includes(detalle)) {
      setError(MENSAJE_DETALLE[evento.tipo] ?? 'Seleccione una opción')
      return
    }
    setError(null)
    setProcesando(true)
    const resultado = await onEditar(evento.id, { fecha, detalle })
    setProcesando(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(
      resultado.pendienteAprobacion
        ? 'Enviado al propietario para confirmación'
        : 'Evento actualizado y alertas recalculadas',
    )
    setEditando(false)
  }

  async function confirmarEliminacion() {
    if (procesando) return
    setProcesando(true)
    const resultado = await onEliminar(evento.id)
    setProcesando(false)
    setConfirmando(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success('Evento eliminado y alertas recalculadas')
  }

  return (
    <li className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-bold">
            {evento.tipo}
            {evento.tipo === 'Tacto' && evento.detalle
              ? ` · Preñada: ${evento.detalle}`
              : ''}
          </p>
          <p className="text-base text-muted-foreground">
            {formatearFecha(evento.fecha)}
            {evento.tipo !== 'Tacto' && evento.detalle ? ` · ${evento.detalle}` : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {!evento.sincronizado && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-warning px-3 py-1 text-sm font-bold text-warning-foreground">
              <CloudOff className="size-4" aria-hidden />
              Sin enviar
            </span>
          )}
          {permiteEditar && !editando && !confirmando && (
            <>
              <button
                type="button"
                onClick={() => {
                  setFecha(evento.fecha)
                  setDetalle(evento.detalle)
                  setError(null)
                  setEditando(true)
                }}
                aria-label={`Editar ${evento.tipo}`}
                className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Pencil className="size-4" aria-hidden />
              </button>
              {permiteEliminar && (
                <button
                  type="button"
                  onClick={() => setConfirmando(true)}
                  aria-label={`Eliminar ${evento.tipo}`}
                  className="flex size-9 items-center justify-center rounded-lg text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {editando && (
        <form
          onSubmit={guardarEdicion}
          className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3"
        >
          <div className="flex flex-col gap-1">
            <Label htmlFor={`ev-fecha-${evento.id}`} className="text-sm font-bold">
              Fecha
            </Label>
            <Input
              id={`ev-fecha-${evento.id}`}
              type="date"
              max={hoy}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="h-11 rounded-xl bg-background text-base"
            />
          </div>
          {opciones ? (
            <div className="grid grid-cols-2 gap-2">
              {opciones.map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setDetalle(op)}
                  className={cn(
                    'h-11 rounded-xl border-2 text-base font-bold',
                    detalle === op
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'bg-background',
                  )}
                >
                  {op}
                </button>
              ))}
            </div>
          ) : evento.tipo === 'Secado' ? null : (
            <Input
              value={detalle}
              onChange={(e) => setDetalle(e.target.value)}
              placeholder="Nota opcional"
              className="h-11 rounded-xl bg-background text-base"
            />
          )}
          {error && (
            <p role="alert" className="text-sm font-semibold text-destructive">
              {error}
            </p>
          )}
          {esMayordomo && (
            <p className="text-xs font-semibold text-muted-foreground">
              Esta corrección quedará pendiente de confirmación del propietario.
            </p>
          )}
          <div className="flex gap-2">
            <Button type="submit" disabled={procesando} className="h-10 font-bold">
              {procesando ? 'Guardando…' : 'Guardar'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditando(false)}
              className="h-10 bg-background font-bold"
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}

      {confirmando && (
        <div className="flex flex-col gap-2 rounded-xl border border-destructive/40 bg-destructive/10 p-3">
          <p className="text-sm font-semibold text-destructive">
            Al eliminar este evento se recalcularán el estado y las alertas de la vaca.
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="destructive"
              disabled={procesando}
              onClick={() => void confirmarEliminacion()}
              className="h-9 text-sm font-bold"
            >
              {procesando ? 'Eliminando…' : 'Confirmar'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmando(false)}
              className="h-9 bg-background text-sm font-bold"
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}

export function FichaView({ id }: { id: string }) {
  const {
    animales,
    eventos,
    alertas,
    solicitudes,
    hoy,
    usuario,
    marcarHecha,
    editarVaca,
    darDeBajaVaca,
    reactivarVaca,
    editarEvento,
    eliminarEvento,
  } = useHato()
  const [tipo, setTipo] = useState<TipoEvento | null>(null)
  const [otroEvento, setOtroEvento] = useState(false)
  const [marcandoId, setMarcandoId] = useState<string | null>(null)
  const [editandoVaca, setEditandoVaca] = useState(false)
  const [dandoDeBaja, setDandoDeBaja] = useState(false)
  const [motivoBaja, setMotivoBaja] = useState<MotivoBaja>('Vendida')
  const [fechaBaja, setFechaBaja] = useState(hoy)
  const [procesandoEstado, setProcesandoEstado] = useState(false)

  async function completar(alertaId: string) {
    if (marcandoId) return
    setMarcandoId(alertaId)
    const resultado = await marcarHecha(alertaId)
    setMarcandoId(null)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    if (resultado.pendienteAprobacion) {
      toast.success('Enviado al propietario para confirmación')
    }
  }

  const animal = animales.find((a) => a.id === id)

  if (!animal) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-xl font-semibold">No se encontró esta vaca.</p>
        <Link
          href="/hato"
          className={buttonVariants({ className: 'h-14 px-6 text-lg font-bold' })}
        >
          Volver al hato
        </Link>
      </div>
    )
  }

  const esPropietario = usuario?.rol === 'propietario'
  const esMayordomo = usuario?.rol === 'mayordomo'
  const solicitudesVaca = solicitudes.filter(
    (s) => s.animalId === id && s.estado === 'pendiente',
  )
  const da = animal.activa ? diasAbiertos(animal, hoy) : null
  const riesgo = animal.activa && enRiesgo(animal, hoy)
  const pendientes = animal.activa
    ? ordenarAlertas(
        alertas.filter((a) => a.animalId === id && a.estado === 'Pendiente'),
      )
    : []
  const proxima = animal.activa ? proximaAlerta(alertas, id) : null
  const paso = siguientePaso(animal)
  const historial = eventos
    .filter((e) => e.animalId === id)
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id.localeCompare(a.id))

  async function confirmarBaja(e: FormEvent) {
    e.preventDefault()
    if (procesandoEstado || !animal) return
    if (!fechaBaja || fechaBaja > hoy) {
      toast.error('Indique una fecha válida para la baja.')
      return
    }
    setProcesandoEstado(true)
    const resultado = await darDeBajaVaca(animal.id, {
      motivo: motivoBaja,
      fecha: fechaBaja,
    })
    setProcesandoEstado(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    setDandoDeBaja(false)
    toast.success(`Vaca ${etiquetaVaca(animal)} dada de baja`)
  }

  async function confirmarReactivacion() {
    if (procesandoEstado || !animal) return
    setProcesandoEstado(true)
    const resultado = await reactivarVaca(animal.id)
    setProcesandoEstado(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    toast.success(`Vaca ${etiquetaVaca(animal)} reactivada`)
  }

  return (
    <div className="flex flex-col gap-7">
      <Link
        href="/hato"
        className="flex h-11 w-fit items-center gap-2 text-lg font-bold text-primary"
      >
        <ArrowLeft className="size-5" aria-hidden />
        Hato
      </Link>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-4xl font-extrabold">
              {etiquetaVaca(animal)}
            </h2>
            <p className="mt-1 text-lg text-muted-foreground">
              {animal.raza} · {animal.edad} {animal.edad === 1 ? 'año' : 'años'}
            </p>
          </div>
          {!editandoVaca && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditandoVaca(true)}
              className="h-11 gap-2 rounded-xl font-bold"
            >
              <Pencil className="size-4" aria-hidden />
              Editar
            </Button>
          )}
        </div>

        {editandoVaca && (
          <FormEditarVaca
            animal={animal}
            animales={animales}
            onGuardar={(v) => editarVaca(animal.id, v)}
            onCancelar={() => setEditandoVaca(false)}
          />
        )}

        {solicitudesVaca.length > 0 && (
          <div className="flex flex-col gap-1.5 rounded-2xl border border-warning bg-warning/20 px-4 py-3 text-sm">
            <p className="flex items-center gap-2 font-bold text-warning-foreground">
              <Clock className="size-4 animate-pulse" aria-hidden />
              En espera de confirmación del propietario
            </p>
            <ul className="list-disc pl-5 text-xs font-medium text-foreground/85">
              {solicitudesVaca.map((s) => (
                <li key={s.id}>{s.resumen}</li>
              ))}
            </ul>
          </div>
        )}

        {!animal.activa ? (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-dashed bg-muted/50 p-4">
            <p className="text-lg font-bold">
              Vaca dada de baja · {animal.motivoBaja ?? 'Sin motivo'}
              {animal.fechaBaja ? ` (${formatearFecha(animal.fechaBaja)})` : ''}
            </p>
            <p className="text-base text-muted-foreground">
              No se muestran alertas ni se pueden registrar nuevos eventos mientras esté inactiva.
            </p>
            {esPropietario && (
              <Button
                type="button"
                disabled={procesandoEstado}
                onClick={() => void confirmarReactivacion()}
                className="h-12 w-fit gap-2 rounded-xl font-bold"
              >
                <RotateCcw className="size-4" aria-hidden />
                {procesandoEstado ? 'Reactivando…' : 'Reactivar vaca'}
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <EstadoBadge estado={animal.estado} className="h-9 px-4 text-base" />
              <span className="text-lg font-bold">
                {da === null ? 'Días abiertos: —' : `Días abiertos: ${da}`}
              </span>
            </div>
            {riesgo && (
              <p
                role="alert"
                className="flex items-center gap-3 rounded-2xl bg-destructive p-4 text-lg font-bold text-background"
              >
                <AlertTriangle className="size-7 shrink-0" aria-hidden />
                Vaca en riesgo: avisar al veterinario
              </p>
            )}
            <p
              className={
                proxima
                  ? 'rounded-2xl border-2 bg-card p-4 text-xl font-bold'
                  : 'text-lg text-muted-foreground'
              }
            >
              {proxima
                ? textoProximo(proxima.tipo, diasEntre(hoy, proxima.fecha))
                : 'Próximo: sin avisos pendientes'}
            </p>
          </>
        )}

        {animal.activa && esPropietario && !dandoDeBaja && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setFechaBaja(hoy)
              setDandoDeBaja(true)
            }}
            className="h-11 w-fit gap-2 rounded-xl border-destructive/40 font-bold text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Archive className="size-4" aria-hidden />
            Dar de baja
          </Button>
        )}

        {animal.activa && esPropietario && dandoDeBaja && (
          <form
            onSubmit={confirmarBaja}
            className="flex flex-col gap-3 rounded-2xl border-2 border-destructive/40 bg-destructive/10 p-4"
          >
            <h3 className="text-lg font-bold text-destructive">Dar de baja vaca</h3>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="motivo-baja" className="text-sm font-bold">
                Motivo
              </Label>
              <Select
                value={motivoBaja}
                onValueChange={(v) => {
                  if (v === 'Vendida' || v === 'Muerta' || v === 'Descarte') {
                    setMotivoBaja(v)
                  }
                }}
              >
                <SelectTrigger
                  id="motivo-baja"
                  className="h-12 w-full rounded-xl bg-background text-base data-[size=default]:h-12"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MOTIVOS_BAJA.map((m) => (
                    <SelectItem key={m} value={m} className="text-base">
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="fecha-baja" className="text-sm font-bold">
                Fecha de baja
              </Label>
              <Input
                id="fecha-baja"
                type="date"
                max={hoy}
                value={fechaBaja}
                onChange={(e) => setFechaBaja(e.target.value)}
                className="h-12 rounded-xl bg-background text-base"
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="submit"
                variant="destructive"
                disabled={procesandoEstado}
                className="h-11 font-bold"
              >
                {procesandoEstado ? 'Guardando…' : 'Confirmar baja'}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDandoDeBaja(false)}
                className="h-11 bg-background font-bold"
              >
                Cancelar
              </Button>
            </div>
          </form>
        )}
      </section>

      {animal.activa && (
        <section aria-labelledby="registrar" className="flex flex-col gap-3">
          <h3 id="registrar" className="font-heading text-2xl font-bold">
            Registrar evento
          </h3>
          {tipo ? (
            <EventoForm
              key={tipo}
              animalId={id}
              tipo={tipo}
              onTerminar={() => {
                setTipo(null)
                setOtroEvento(false)
              }}
            />
          ) : otroEvento ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                {TIPOS.map((t) => (
                  <Button
                    key={t}
                    variant={t === 'Parto' ? 'default' : 'secondary'}
                    onClick={() => setTipo(t)}
                    className="h-20 rounded-2xl text-xl font-bold"
                  >
                    {t}
                  </Button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setOtroEvento(false)}
                className="h-11 w-fit text-lg font-bold text-primary underline underline-offset-4"
              >
                Volver
              </button>
            </>
          ) : (
            <>
              <Button
                onClick={() => setTipo(paso.tipo)}
                className="h-20 rounded-2xl text-2xl font-bold"
              >
                {paso.etiqueta}
              </Button>
              <button
                type="button"
                onClick={() => setOtroEvento(true)}
                className="h-11 w-fit text-lg font-bold text-primary underline underline-offset-4"
              >
                Otro evento
              </button>
            </>
          )}
        </section>
      )}

      {animal.activa && (
        <section aria-labelledby="avisos" className="flex flex-col gap-3">
          <h3 id="avisos" className="font-heading text-2xl font-bold">
            Avisos de esta vaca
          </h3>
          {pendientes.length === 0 ? (
            <p className="text-lg text-muted-foreground">Sin avisos pendientes.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {pendientes.map((a) => (
                <AlertaItem
                  key={a.id}
                  alerta={a}
                  animal={animal}
                  nivel={nivelAlerta(a, hoy)}
                  hoy={hoy}
                  guardando={marcandoId === a.id}
                  onHecho={() => void completar(a.id)}
                />
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="historial" className="flex flex-col gap-3">
        <h3 id="historial" className="font-heading text-2xl font-bold">
          Historial
        </h3>
        {historial.length === 0 ? (
          <p className="text-lg text-muted-foreground">Todavía no hay eventos.</p>
        ) : (
          <ul className="flex flex-col divide-y rounded-2xl border-2 bg-card">
            {historial.map((e) => (
              <ItemEvento
                key={e.id}
                evento={e}
                hoy={hoy}
                permiteEditar={animal.activa}
                permiteEliminar={esPropietario}
                esMayordomo={esMayordomo}
                onEditar={editarEvento}
                onEliminar={eliminarEvento}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
