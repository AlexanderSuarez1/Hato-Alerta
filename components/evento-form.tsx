'use client'

import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useHato } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { TipoEvento } from '@/lib/types'
import { OPCIONES_DETALLE, validarEvento } from '@/lib/validacion'

const TITULO_OPCIONES: Partial<Record<TipoEvento, string>> = {
  Servicio: 'Tipo de servicio',
  Tacto: '¿Está preñada?',
  Parto: 'Cría',
}

function MensajeError({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null
  return (
    <p id={id} role="alert" className="text-base font-semibold text-destructive">
      {texto}
    </p>
  )
}

export function EventoForm({
  animalId,
  tipo,
  onTerminar,
}: {
  animalId: string
  tipo: TipoEvento
  onTerminar: () => void
}) {
  const { animales, eventos, hoy, registrarEvento } = useHato()
  const [fecha, setFecha] = useState(hoy)
  const [detalle, setDetalle] = useState('')
  const [fechaTocada, setFechaTocada] = useState(false)
  const [detalleTocado, setDetalleTocado] = useState(false)
  const [guardando, setGuardando] = useState(false)

  const animal = animales.find((a) => a.id === animalId)
  const opciones = OPCIONES_DETALLE[tipo]

  const errores = animal
    ? validarEvento(
        { tipo, fecha, detalle },
        animal,
        eventos.filter((e) => e.animalId === animalId),
        hoy,
      )
    : { tipo: 'No se encontró esta vaca' }
  const valido = Object.keys(errores).length === 0

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!valido || guardando) return
    setGuardando(true)
    const resultado = await registrarEvento({
      animalId,
      tipo,
      fecha,
      detalle: detalle.trim(),
    })
    setGuardando(false)
    if (!resultado.ok) {
      toast.error(resultado.error)
      return
    }
    if (resultado.pendienteAprobacion) {
      toast.success('Enviado al propietario para confirmación')
      onTerminar()
      return
    }
    toast.success(`${tipo} registrado`, {
      description: resultado.resumen ? `Aviso creado — ${resultado.resumen}` : undefined,
    })
    onTerminar()
  }

  const errorFecha = fechaTocada || errores.fecha?.startsWith('Ya hay') ? errores.fecha : undefined
  const errorDetalle = detalleTocado || fechaTocada ? errores.detalle : undefined

  return (
    <form
      onSubmit={guardar}
      noValidate
      className="flex flex-col gap-5 rounded-2xl border-2 bg-card p-5"
    >
      <h3 className="font-heading text-2xl font-bold">Registrar {tipo.toLowerCase()}</h3>

      <MensajeError id="error-tipo" texto={errores.tipo} />

      <div className="flex flex-col gap-2">
        <Label htmlFor="fecha" className="text-lg font-bold">
          Fecha
        </Label>
        <Input
          id="fecha"
          type="date"
          max={hoy}
          value={fecha}
          onChange={(e) => {
            setFecha(e.target.value)
            setFechaTocada(true)
          }}
          onBlur={() => setFechaTocada(true)}
          aria-invalid={errorFecha ? true : undefined}
          aria-describedby={errorFecha ? 'error-fecha' : undefined}
          className="h-14 rounded-2xl text-lg md:text-lg"
        />
        <MensajeError id="error-fecha" texto={errorFecha} />
      </div>

      {opciones ? (
        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={errorDetalle ? 'error-detalle' : undefined}
        >
          <legend className="mb-2 text-lg font-bold">{TITULO_OPCIONES[tipo]}</legend>
          <div role="radiogroup" className="grid grid-cols-2 gap-3">
            {opciones.map((op) => (
              <button
                key={op}
                type="button"
                role="radio"
                aria-checked={detalle === op}
                onClick={() => {
                  setDetalle(op)
                  setDetalleTocado(true)
                }}
                className={cn(
                  'h-16 rounded-2xl border-2 text-xl font-bold',
                  detalle === op
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background hover:bg-muted',
                )}
              >
                {op}
              </button>
            ))}
          </div>
          <MensajeError id="error-detalle" texto={errorDetalle} />
        </fieldset>
      ) : tipo === 'Secado' ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="detalle" className="text-lg font-bold">
            Nota <span className="font-medium text-muted-foreground">(opcional)</span>
          </Label>
          <Input
            id="detalle"
            value={detalle}
            onChange={(e) => setDetalle(e.target.value)}
            placeholder="Ej. Celo fuerte, moco claro"
            className="h-14 rounded-2xl text-lg md:text-lg"
          />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <Button
          type="submit"
          disabled={!valido || guardando}
          className="h-16 rounded-2xl text-xl font-bold"
        >
          {guardando ? 'Guardando…' : 'Guardar'}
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
