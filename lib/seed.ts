import { sumarDias } from './fechas'
import { aplicarEvento } from './rules'
import type { Alerta, Animal, Evento, Fecha, TipoEvento } from './types'

interface BaseVaca {
  numero: string
  nombre: string
  raza: string
  edad: number
  // [tipo, días relativos a hoy, detalle] en orden cronológico
  historia: [TipoEvento, number, string][]
}

const VACAS: BaseVaca[] = [
  {
    numero: '101',
    nombre: 'Paloma',
    raza: 'Holstein',
    edad: 4,
    historia: [
      ['Parto', -200, 'Hembra'],
      ['Servicio', -150, 'IA'],
      ['Tacto', -105, 'Sí'],
    ],
  },
  {
    numero: '102',
    nombre: 'Lucero',
    raza: 'Jersey',
    edad: 3,
    historia: [['Parto', -55, 'Macho']],
  },
  {
    numero: '103',
    nombre: 'Margarita',
    raza: 'Pardo Suizo',
    edad: 5,
    historia: [
      ['Parto', -70, 'Hembra'],
      ['Servicio', -37, 'Monta'],
    ],
  },
  {
    numero: '104',
    nombre: 'Canela',
    raza: 'Holstein',
    edad: 2,
    historia: [
      ['Parto', -85, 'Hembra'],
      ['Celo', -19, ''],
    ],
  },
  {
    numero: '106',
    nombre: 'Luna',
    raza: 'Jersey',
    edad: 4,
    historia: [
      ['Parto', -330, 'Hembra'],
      ['Servicio', -250, 'Monta'],
      ['Tacto', -205, 'Sí'],
    ],
  },
]

export function crearDatosEjemplo(hoy: Fecha): {
  animales: Animal[]
  eventos: Evento[]
  alertas: Alerta[]
} {
  const animales: Animal[] = []
  const eventos: Evento[] = []
  let alertas: Alerta[] = []

  VACAS.forEach((v, i) => {
    let animal: Animal = {
      id: `vaca-${i + 1}`,
      numero: v.numero,
      nombre: v.nombre,
      raza: v.raza,
      edad: v.edad,
      estado: 'Vacía',
      activa: true,
    }
    v.historia.forEach(([tipo, dias, detalle], j) => {
      const evento: Evento = {
        id: `ev-${i + 1}-${j + 1}`,
        animalId: animal.id,
        tipo,
        fecha: sumarDias(hoy, dias),
        detalle,
        sincronizado: true,
      }
      const resultado = aplicarEvento(animal, evento, alertas)
      animal = resultado.animal
      alertas = resultado.alertas
      eventos.push(evento)
    })
    animales.push(animal)
  })

  return { animales, eventos, alertas }
}
