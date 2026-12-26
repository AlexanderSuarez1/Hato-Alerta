export type EstadoAnimal =
  | 'Vacía'
  | 'Vigilancia celo'
  | 'Servida'
  | 'Preñada'
  | 'Seca'

export type TipoEvento = 'Parto' | 'Celo' | 'Servicio' | 'Tacto' | 'Secado'

export type EstadoInicial = 'Vacía' | 'En celo' | 'Servida' | 'Preñada'

export const ESTADOS_INICIALES: EstadoInicial[] = [
  'Vacía',
  'En celo',
  'Servida',
  'Preñada',
]

export interface RegistroInicial {
  estado: EstadoInicial | ''
  fechaParto: Fecha
  fechaCelo: Fecha
  fechaServicio: Fecha
  tipoServicio: string
  fechaTacto: Fecha
}

export type TipoAlerta =
  | 'Fin de espera'
  | 'Próximo celo'
  | 'Tacto'
  | 'Parto probable'
  | 'Secado'
  | 'Vigilar celo'

export type EstadoAlerta = 'Pendiente' | 'Hecha'

export type Rol = 'super_admin' | 'propietario' | 'mayordomo'

export interface PerfilUsuario {
  id: string
  nombre: string
  rol: Rol
  fincaId: string | null
  fincaNombre: string | null
  fincaActiva: boolean
  fincaPlan: string | null
  limiteAnimales: number | null
}

// Formato AAAA-MM-DD
export type Fecha = string

export const RAZAS = [
  'Holstein',
  'Jersey',
  'Normando',
  'Ayrshire',
  'Pardo Suizo',
  'Gyrolando',
  'Cruce',
] as const

export type MotivoBaja = 'Vendida' | 'Muerta' | 'Descarte'

export const MOTIVOS_BAJA: MotivoBaja[] = ['Vendida', 'Muerta', 'Descarte']

export interface Animal {
  id: string
  numero: string
  nombre: string
  raza: string
  edad: number
  estado: EstadoAnimal
  ultimoParto?: Fecha
  ultimoServicio?: Fecha
  activa: boolean
  motivoBaja?: MotivoBaja
  fechaBaja?: Fecha
}

export interface Evento {
  id: string
  animalId: string
  tipo: TipoEvento
  fecha: Fecha
  detalle: string
  sincronizado: boolean
}

export interface Alerta {
  id: string
  animalId: string
  tipo: TipoAlerta
  fecha: Fecha
  estado: EstadoAlerta
}

export type TipoSolicitudCambio =
  | 'AGREGAR_VACA'
  | 'EDITAR_VACA'
  | 'REGISTRAR_EVENTO'
  | 'EDITAR_EVENTO'
  | 'MARCAR_HECHA'

export type EstadoSolicitud = 'pendiente' | 'aprobada' | 'rechazada'

export interface SolicitudCambio {
  id: string
  fincaId: string
  solicitadoPor: string
  solicitanteNombre: string
  tipo: TipoSolicitudCambio
  animalId?: string
  resumen: string
  payload: Record<string, unknown>
  estado: EstadoSolicitud
  notaPropietario?: string
  resueltoPor?: string
  resueltoEn?: string
  createdAt: string
}
