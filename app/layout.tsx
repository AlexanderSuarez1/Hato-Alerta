import type { Metadata, Viewport } from 'next'
import { Bricolage_Grotesque, Nunito } from 'next/font/google'
import { HatoProvider } from '@/lib/store'
import { SwRegister } from '@/components/sw-register'
import { Toaster } from '@/components/ui/sonner'
import './globals.css'

const nunito = Nunito({ subsets: ['latin'], variable: '--font-nunito' })
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  variable: '--font-bricolage',
})

const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: 'HatoAlerta · Planificador de reproducción',
  description:
    'Planifica partos, celos, servicios y tactos de tu hato lechero. Avisos claros para pequeños productores.',
  openGraph: {
    type: 'website',
    locale: 'es_CO',
    siteName: 'HatoAlerta',
    title: 'HatoAlerta · Planificador de reproducción',
    description:
      'Control de partos, celos, secados y tactos. Funciona sin señal en el potrero y con aprobación del propietario.',
    images: [{ url: '/icons/icon-512.png', width: 512, height: 512 }],
  },
  appleWebApp: {
    capable: true,
    title: 'HatoAlerta',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#2f6b45',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="es"
      className={`${nunito.variable} ${bricolage.variable} bg-background`}
    >
      <body className="font-sans antialiased">
        <HatoProvider>
          <SwRegister />
          {children}
          <Toaster position="top-center" />
        </HatoProvider>
      </body>
    </html>
  )
}
