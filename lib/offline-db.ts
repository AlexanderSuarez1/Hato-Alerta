import type {
  Alerta,
  Animal,
  Evento,
  Fecha,
  MotivoBaja,
  PerfilUsuario,
  SolicitudCambio,
} from './types'

const DB_NAME = 'hatoalerta-offline'
const DB_VERSION = 1
const STORE_CACHE = 'cache_finca'
const STORE_COLA = 'cola_pendientes'

export interface CacheFinca {
  fincaId: string
  perfil: PerfilUsuario
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
  solicitudes?: SolicitudCambio[]
  actualizadoEn: string
}

export type TipoOperacionCola =
  | 'AGREGAR_VACA'
  | 'EDITAR_VACA'
  | 'BAJA_VACA'
  | 'REACTIVAR_VACA'
  | 'REGISTRAR_EVENTO'
  | 'EDITAR_EVENTO'
  | 'ELIMINAR_EVENTO'
  | 'MARCAR_HECHA'
  | 'CREAR_SOLICITUD'

export interface PayloadsCola {
  AGREGAR_VACA: {
    animal: Animal
    eventos: Evento[]
    alertas: Alerta[]
    creadoPor: string
  }
  EDITAR_VACA: {
    id: string
    numero: string
    nombre: string
    raza: string
    edad: number
  }
  BAJA_VACA: {
    id: string
    motivo: MotivoBaja
    fecha: Fecha
  }
  REACTIVAR_VACA: {
    id: string
  }
  REGISTRAR_EVENTO: {
    evento: Evento
    animalActualizado: Animal
    nuevasAlertas: Alerta[]
    creadoPor: string
  }
  EDITAR_EVENTO: {
    eventoId: string
    fecha: Fecha
    detalle: string
    animalActualizado: Animal
    alertasRecalculadas: Alerta[]
  }
  ELIMINAR_EVENTO: {
    eventoId: string
    animalActualizado: Animal
    alertasRecalculadas: Alerta[]
  }
  MARCAR_HECHA: {
    alertaId: string
  }
  CREAR_SOLICITUD: {
    solicitud: SolicitudCambio
  }
}

export type OperacionCola = {
  [K in TipoOperacionCola]: {
    id: string
    fincaId: string
    tipo: K
    payload: PayloadsCola[K]
    creadoEn: string
  }
}[TipoOperacionCola]

function disponible(): boolean {
  return typeof indexedDB !== 'undefined'
}

function abrirDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'fincaId' })
      }
      if (!db.objectStoreNames.contains(STORE_COLA)) {
        db.createObjectStore(STORE_COLA, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function ejecutar<T>(
  storeName: string,
  mode: IDBTransactionMode,
  accion: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await abrirDB()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode)
    const req = accion(tx.objectStore(storeName))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
    tx.oncomplete = () => db.close()
    tx.onerror = () => {
      db.close()
      reject(tx.error)
    }
  })
}

export async function leerCacheFinca(fincaId: string): Promise<CacheFinca | null> {
  if (!disponible()) return null
  try {
    const dato = await ejecutar<CacheFinca | undefined>(
      STORE_CACHE,
      'readonly',
      (store) => store.get(fincaId),
    )
    return dato ?? null
  } catch {
    return null
  }
}

export async function leerUltimaCacheFinca(): Promise<CacheFinca | null> {
  if (!disponible()) return null
  try {
    const todos = await ejecutar<CacheFinca[]>(
      STORE_CACHE,
      'readonly',
      (store) => store.getAll(),
    )
    if (!todos.length) return null
    return todos.sort((a, b) =>
      b.actualizadoEn.localeCompare(a.actualizadoEn),
    )[0]
  } catch {
    return null
  }
}

export async function guardarCacheFinca(cache: CacheFinca): Promise<void> {
  if (!disponible()) return
  try {
    await ejecutar(STORE_CACHE, 'readwrite', (store) => store.put(cache))
  } catch {
    // Almacenamiento lleno o bloqueado: la app sigue operando en memoria
  }
}

export async function limpiarCacheFinca(fincaId?: string): Promise<void> {
  if (!disponible()) return
  try {
    if (fincaId) {
      await ejecutar(STORE_CACHE, 'readwrite', (store) => store.delete(fincaId))
    } else {
      await ejecutar(STORE_CACHE, 'readwrite', (store) => store.clear())
    }
  } catch {
    // Sin impacto si IndexedDB no está disponible
  }
}

export async function encolarOperacion(op: OperacionCola): Promise<void> {
  if (!disponible()) return
  await ejecutar(STORE_COLA, 'readwrite', (store) => store.put(op))
}

export async function listarColaFinca(fincaId: string): Promise<OperacionCola[]> {
  if (!disponible()) return []
  try {
    const todas = await ejecutar<OperacionCola[]>(
      STORE_COLA,
      'readonly',
      (store) => store.getAll(),
    )
    return todas
      .filter((op) => op.fincaId === fincaId)
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
  } catch {
    return []
  }
}

export async function eliminarOperacionCola(id: string): Promise<void> {
  if (!disponible()) return
  await ejecutar(STORE_COLA, 'readwrite', (store) => store.delete(id))
}

export async function contarColaFinca(fincaId: string): Promise<number> {
  const lista = await listarColaFinca(fincaId)
  return lista.length
}
