// Мини-описание Deno API: нужно только для проверки типов функций обычным tsc.

interface DenoConn {
  read(p: Uint8Array): Promise<number | null>
  write(p: Uint8Array): Promise<number>
  close(): void
}

declare const Deno: {
  env: { get(key: string): string | undefined }
  serve(handler: (req: Request) => Response | Promise<Response>): void
  connect(options: { hostname: string; port: number }): Promise<DenoConn>
  connectTls(options: { hostname: string; port: number }): Promise<DenoConn>
  startTls(conn: DenoConn, options: { hostname: string }): Promise<DenoConn>
}
