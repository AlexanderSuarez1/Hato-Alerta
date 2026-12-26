'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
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
import { formatearFecha } from '@/lib/fechas'
import { fechasPrenez } from '@/lib/rules'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'
import { ESTADOS_INICIALES, RAZAS, type RegistroInicial } from '@/lib/types'
import {
  OPCIONES_DETALLE,
  validarRegistro,
  validarVaca,
  type ErroresRegistro,
  type ErroresVaca,
} from '@/lib/validacion'

type Campo = keyof ErroresVaca | keyof ErroresRegistro

const REGISTRO_VACIO: RegistroInicial = {
  estado: '',
  fechaParto: '',
  fechaCelo: '',
  fechaServicio: '',
  tipoServicio: '',
  fechaTacto: '',
}

function enDias(dias: number): string {
  if (dias === 0) return 'hoy'
  if (dias === 1) return 'mañana'
  if (dias === -1) return 'ayer'
  if (dias < 0) return `hace ${-dias} días`
  return `en ${dias} días`
}

function CampoFecha({
  id,
  titulo,
  opcional,
  valor,
  max,
  error,
  onCambio,
  onTocar,
}: {
  id: string
  titulo: string
  opcional?: boolean
  valor: string
  max: string
  error?: string
  onCambio: (v: string) => void
  onTocar: () => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-lg font-bold">
        {titulo}
        {opcional && (
          <span className="font-medium text-muted-foreground"> (opcional)</span>
        )}
      </Label>
      <Input
        id={id}
        type="date"
        max={max}
        value={valor}
        onChange={(e) => {
          onCambio(e.target.value)
          onTocar()
        }}
        onBlur={onTocar}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `error-${id}` : undefined}
        className="h-14 rounded-2xl text-lg md:text-lg"
      />
      <MensajeError id={`error-${id}`} texto={error} />
    </div>
  )
}

function MensajeError({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null
  return (
    <p id={id} role="alert" className="text-base font-semibold text-destructive">
      {texto}
    </p>
  )
}

export function VacaForm({ onTerminar }: { onTerminar: () => void }) {
  const { animales, agregarVaca, hoy } = useHato()
  const [numero, setNumero] = useState('')
  const [nombre, setNombre] = useState('')
  const [raza, setRaza] = useState('')
  const [edad, setEdad] = useState('')
  const [registro, setRegistro] = useState<RegistroInicial>(REGISTRO_VACIO)
  const [tocados, setTocados] = useState<Partial<Record<Campo, boolean>>>({})
  const [guardando, setGuardando] = useState(false)

  const erroresVaca = validarVaca({ numero, nombre, raza, edad }, animales)
  const erroresRegistro = validarRegistro(registro, hoy)
  const errores: Partial<Record<Campo, string>> = { ...erroresVaca, ...erroresRegistro }
  const valido = Object.keys(errores).length === 0

  const tocar = (campo: Campo) => setTocados((t) => ({ ...t, [campo]: true }))
  const error = (campo: Campo) => (tocados[campo] ? errores[campo] : undefined)
  const poner = (cambios: Partial<RegistroInicial>) =>
    setRegistro((r) => ({ ...r, ...cambios }))

  const resumenPrenez =
    registro.estado === 'Preñada' && registro.fechaServicio && !erroresRegistro.fechaServicio
      ? fechasPrenez(registro.fechaServicio, hoy)
      : null
  const textoPrenez = resumenPrenez
    ? `Secado: ${formatearFecha(resumenPrenez.secado)} (${enDias(resumenPrenez.diasSecado)}) · Parto probable: ${formatearFecha(resumenPrenez.parto)}`
    : null

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!valido || guardando) return
    setGuardando(true)
    const resultado = await agregarVaca({
      numero,
      nombre,
      raza,
      edad: Number(edad),
      registro,
    })
    setGuardando(false)
    if (!resultado.ok) {
      if (resultado.error.includes('número')) {
        setTocados((t) => ({ ...t, numero: true }))
      }
      toast.error(resultado.error)
      return
    }
    if (resultado.pendienteAprobacion) {
      toast.success('Enviado al propietario para confirmación')
      onTerminar()
      return
    }
    const aviso = textoPrenez ?? resultado.resumen
    toast.success(`Vaca ${numero.trim()} · ${nombre.trim()} agregada`, {
      description: aviso ? `Aviso creado — ${aviso}` : undefined,
    })
    onTerminar()
  }

  return (
    <form onSubmit={guardar} noValidate className="flex flex-col gap-5">
      <h2 className="font-heading text-2xl font-bold">Nueva vaca</h2>

      <div className="flex flex-col gap-2">
        <Label htmlFor="numero" className="text-lg font-bold">
          Número
        </Label>
        <Input
          id="numero"
          value={numero}
          onChange={(e) => {
            setNumero(e.target.value)
            tocar('numero')
          }}
          onBlur={() => tocar('numero')}
          inputMode="numeric"
          placeholder="Ej. 107"
          aria-invalid={error('numero') ? true : undefined}
          aria-describedby={error('numero') ? 'error-numero' : undefined}
          className="h-14 rounded-2xl text-lg md:text-lg"
        />
        <MensajeError id="error-numero" texto={error('numero')} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="nombre" className="text-lg font-bold">
          Nombre
        </Label>
        <Input
          id="nombre"
          value={nombre}
          onChange={(e) => {
            setNombre(e.target.value)
            tocar('nombre')
          }}
          onBlur={() => tocar('nombre')}
          maxLength={30}
          autoComplete="off"
          placeholder="Ej. Lucero"
          aria-invalid={error('nombre') ? true : undefined}
          aria-describedby={error('nombre') ? 'error-nombre' : undefined}
          className="h-14 rounded-2xl text-lg md:text-lg"
        />
        <MensajeError id="error-nombre" texto={error('nombre')} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="raza" className="text-lg font-bold">
          Raza
        </Label>
        <Select
          value={raza}
          onValueChange={(v) => {
            if (v) setRaza(v)
            tocar('raza')
          }}
          onOpenChange={(abierto) => {
            if (!abierto) tocar('raza')
          }}
        >
          <SelectTrigger
            id="raza"
            aria-invalid={error('raza') ? true : undefined}
            aria-describedby={error('raza') ? 'error-raza' : undefined}
            className="h-14 w-full rounded-2xl text-lg data-[size=default]:h-14"
          >
            <SelectValue placeholder="Elija una raza" />
          </SelectTrigger>
          <SelectContent>
            {RAZAS.map((r) => (
              <SelectItem key={r} value={r} className="py-3 text-lg">
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <MensajeError id="error-raza" texto={error('raza')} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="edad" className="text-lg font-bold">
          Edad (años)
        </Label>
        <Input
          id="edad"
          type="number"
          min={1}
          max={20}
          step={1}
          value={edad}
          onChange={(e) => {
            setEdad(e.target.value)
            tocar('edad')
          }}
          onBlur={() => tocar('edad')}
          inputMode="numeric"
          placeholder="Ej. 3"
          aria-invalid={error('edad') ? true : undefined}
          aria-describedby={error('edad') ? 'error-edad' : undefined}
          className="h-14 rounded-2xl text-lg md:text-lg"
        />
        <MensajeError id="error-edad" texto={error('edad')} />
      </div>

      <fieldset
        className="flex flex-col gap-3"
        aria-describedby={error('estado') ? 'error-estado' : undefined}
      >
        <legend className="mb-1 text-lg font-bold">¿En qué estado está?</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-3">
          {ESTADOS_INICIALES.map((op) => (
            <button
              key={op}
              type="button"
              role="radio"
              aria-checked={registro.estado === op}
              onClick={() => {
                poner({ estado: op })
                tocar('estado')
              }}
              className={cn(
                'h-20 rounded-2xl border-2 text-xl font-bold',
                registro.estado === op
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-background hover:bg-muted',
              )}
            >
              {op}
            </button>
          ))}
        </div>
        <MensajeError id="error-estado" texto={error('estado')} />
      </fieldset>

      {registro.estado === 'Vacía' && (
        <CampoFecha
          id="fecha-parto"
          titulo="Fecha del último parto"
          opcional
          valor={registro.fechaParto}
          max={hoy}
          error={error('fechaParto')}
          onCambio={(v) => poner({ fechaParto: v })}
          onTocar={() => tocar('fechaParto')}
        />
      )}

      {registro.estado === 'En celo' && (
        <CampoFecha
          id="fecha-celo"
          titulo="Fecha del celo"
          valor={registro.fechaCelo}
          max={hoy}
          error={error('fechaCelo')}
          onCambio={(v) => poner({ fechaCelo: v })}
          onTocar={() => tocar('fechaCelo')}
        />
      )}

      {(registro.estado === 'Servida' || registro.estado === 'Preñada') && (
        <CampoFecha
          id="fecha-servicio"
          titulo="Fecha del servicio"
          valor={registro.fechaServicio}
          max={hoy}
          error={error('fechaServicio')}
          onCambio={(v) => poner({ fechaServicio: v })}
          onTocar={() => tocar('fechaServicio')}
        />
      )}

      {registro.estado === 'Servida' && (
        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={error('tipoServicio') ? 'error-tipoServicio' : undefined}
        >
          <legend className="mb-2 text-lg font-bold">Tipo de servicio</legend>
          <div role="radiogroup" className="grid grid-cols-2 gap-3">
            {OPCIONES_DETALLE.Servicio?.map((op) => (
              <button
                key={op}
                type="button"
                role="radio"
                aria-checked={registro.tipoServicio === op}
                onClick={() => {
                  poner({ tipoServicio: op })
                  tocar('tipoServicio')
                }}
                className={cn(
                  'h-16 rounded-2xl border-2 text-xl font-bold',
                  registro.tipoServicio === op
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background hover:bg-muted',
                )}
              >
                {op}
              </button>
            ))}
          </div>
          <MensajeError id="error-tipoServicio" texto={error('tipoServicio')} />
        </fieldset>
      )}

      {registro.estado === 'Preñada' && (
        <CampoFecha
          id="fecha-tacto"
          titulo="Fecha del tacto"
          valor={registro.fechaTacto}
          max={hoy}
          error={error('fechaTacto')}
          onCambio={(v) => poner({ fechaTacto: v })}
          onTocar={() => tocar('fechaTacto')}
        />
      )}

      {textoPrenez && (
        <p
          role="status"
          className="rounded-2xl border-2 border-primary bg-accent p-4 text-lg font-bold text-accent-foreground"
        >
          {textoPrenez}
        </p>
      )}

      <div className="flex flex-col gap-3 pt-2">
        <Button
          type="submit"
          disabled={!valido || guardando}
          className="h-16 rounded-2xl text-xl font-bold"
        >
          {guardando ? 'Guardando…' : 'Guardar vaca'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onTerminar}
          className="h-14 rounded-2xl text-lg font-bold"
        >
          Cancelar
        </Button>
      </div>
    </form>
  )
}
