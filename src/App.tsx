import { Outlet, ScrollRestoration } from '@tanstack/react-router'
import * as React from 'react'

export function App() {
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>FACOM Service Desk</title>
      </head>
      <body>
        {children}
        <ScrollRestoration />
      </body>
    </html>
  )
}
