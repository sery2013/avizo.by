// Мини-описание Deno API: нужно только для проверки типов функций обычным tsc.
declare const Deno: {
  env: { get(key: string): string | undefined }
  serve(handler: (req: Request) => Response | Promise<Response>): void
}
