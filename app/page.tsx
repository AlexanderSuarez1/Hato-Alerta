import Link from 'next/link'
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Milk,
  ShieldCheck,
  WifiOff,
} from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const BENEFICIOS = [
  {
    titulo: 'Offline en potrero',
    descripcion:
      'Consulta tu hato y registra partos, celos o servicios sin señal. Todo se sincroniza solo al volver la conexión.',
    icono: WifiOff,
  },
  {
    titulo: 'Alertas diarias',
    descripcion:
      'Recibe avisos en el celular de tactos, secados, próximos celos y vacas con días abiertos en riesgo.',
    icono: Bell,
  },
  {
    titulo: 'Control de mayordomo con aprobación',
    descripcion:
      'Tu mayordomo registra el día a día y tú confirmas cada cambio desde tu celular antes de aplicarlo al hato oficial.',
    icono: ShieldCheck,
  },
  {
    titulo: 'Reportes listos para veterinario',
    descripcion:
      'Exporta tu hato a Excel (CSV), imprime resúmenes limpios y comparte alertas urgentes por WhatsApp en un toque.',
    icono: ClipboardList,
  },
]

const PLANES = [
  {
    nombre: 'Prueba / Trial',
    limite: 'Hasta 50 animales',
    descripcion: 'Ideal para probar HatoAlerta con tu hato en campo real.',
    destacado: false,
    mensaje: 'Hola, quiero activar el plan Prueba / Trial (hasta 50 animales) en HatoAlerta.',
  },
  {
    nombre: 'Básico',
    limite: 'Hasta 100 animales',
    descripcion: 'Para fincas lecheras pequeñas con propietario y mayordomo.',
    destacado: true,
    mensaje: 'Hola, quiero activar el plan Básico (hasta 100 animales) en HatoAlerta.',
  },
  {
    nombre: 'Pro',
    limite: 'Hasta 300 animales',
    descripcion: 'Para hatos en crecimiento que necesitan control total.',
    destacado: false,
    mensaje: 'Hola, quiero activar el plan Pro (hasta 300 animales) en HatoAlerta.',
  },
]

const CARACTERISTICAS_COMUNES = [
  'Funciona sin señal en el potrero',
  'Alertas en celular y resumen por WhatsApp',
  'Aprobación del propietario para gestiones',
  'Reportes CSV e impresión para veterinario',
]

function enlacePlan(mensaje: string) {
  const numero = process.env.NEXT_PUBLIC_WHATSAPP_VENTAS?.replace(/\D/g, '')
  if (!numero) return { href: '/login', externo: false }
  return {
    href: `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`,
    externo: true,
  }
}

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Milk className="size-6" aria-hidden />
            </span>
            <span className="font-heading text-xl font-extrabold tracking-tight">
              HatoAlerta
            </span>
          </div>
          <Link
            href="/login"
            className={buttonVariants({
              className: 'h-10 rounded-xl px-4 text-sm font-bold',
            })}
          >
            Iniciar sesión
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto flex max-w-5xl flex-col items-start gap-6 px-4 py-14 sm:py-20">
          <span className="inline-flex items-center rounded-full bg-secondary px-3.5 py-1 text-sm font-bold text-secondary-foreground">
            Hecho para ganaderos de leche
          </span>
          <h1 className="max-w-3xl font-heading text-4xl font-extrabold tracking-tight text-balance sm:text-5xl">
            No pierdas ni un celo, tacto, secado ni parto en tu hato.
          </h1>
          <p className="max-w-2xl text-lg text-pretty text-muted-foreground sm:text-xl">
            HatoAlerta te avisa en el celular qué vaca atender cada día. Funciona
            sin señal en el potrero y te da control total sobre los registros de
            tu mayordomo con confirmación del propietario.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <a
              href="#planes"
              className={buttonVariants({
                className: 'h-14 rounded-2xl px-7 text-lg font-bold',
              })}
            >
              Ver planes
            </a>
            <Link
              href="/login"
              className={buttonVariants({
                variant: 'outline',
                className: 'h-14 rounded-2xl px-7 text-lg font-bold',
              })}
            >
              Iniciar sesión
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="beneficios"
          className="border-y bg-muted/40 py-14"
        >
          <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4">
            <h2
              id="beneficios"
              className="font-heading text-3xl font-extrabold tracking-tight"
            >
              Control claro desde el primer día
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {BENEFICIOS.map(({ titulo, descripcion, icono: Icono }) => (
                <article
                  key={titulo}
                  className="flex flex-col gap-3 rounded-2xl border-2 bg-card p-5"
                >
                  <span className="flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icono className="size-6" aria-hidden />
                  </span>
                  <h3 className="font-heading text-xl font-bold">{titulo}</h3>
                  <p className="text-base text-muted-foreground">{descripcion}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="planes" aria-labelledby="titulo-planes" className="py-14">
          <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4">
            <div className="flex flex-col gap-2">
              <h2
                id="titulo-planes"
                className="font-heading text-3xl font-extrabold tracking-tight"
              >
                Planes según el tamaño de tu hato
              </h2>
              <p className="text-lg text-muted-foreground">
                Activación directa y acompañada para tu finca.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {PLANES.map((plan) => {
                const cta = enlacePlan(plan.mensaje)
                return (
                  <article
                    key={plan.nombre}
                    className={cn(
                      'flex flex-col gap-5 rounded-2xl border-2 bg-card p-6',
                      plan.destacado && 'border-primary shadow-sm',
                    )}
                  >
                    <div className="flex flex-col gap-1">
                      <h3 className="font-heading text-2xl font-bold">
                        {plan.nombre}
                      </h3>
                      <p className="text-lg font-extrabold text-primary">
                        {plan.limite}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {plan.descripcion}
                      </p>
                    </div>

                    <ul className="flex flex-1 flex-col gap-2.5 text-sm font-medium">
                      {CARACTERISTICAS_COMUNES.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 size-4 shrink-0 text-primary"
                            aria-hidden
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>

                    {cta.externo ? (
                      <a
                        href={cta.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={buttonVariants({
                          variant: plan.destacado ? 'default' : 'secondary',
                          className: 'h-12 w-full rounded-xl text-base font-bold',
                        })}
                      >
                        Solicitar activación
                      </a>
                    ) : (
                      <Link
                        href={cta.href}
                        className={buttonVariants({
                          variant: plan.destacado ? 'default' : 'secondary',
                          className: 'h-12 w-full rounded-xl text-base font-bold',
                        })}
                      >
                        Ingresar
                      </Link>
                    )}
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t bg-card py-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            HatoAlerta · Reproducción bovina bajo control
          </p>
          <Link
            href="/login"
            className="font-bold text-primary underline-offset-4 hover:underline"
          >
            Iniciar sesión
          </Link>
        </div>
      </footer>
    </div>
  )
}
