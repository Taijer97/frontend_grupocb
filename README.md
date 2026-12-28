# Gnsis 2 · Frontend

Interfaz web del ERP de Grupo CB: compras, stock, créditos, cobranzas, préstamos personales, gastos, comisiones y administración. Funciona en computadora y celular.

La API está en otro repositorio: [backend_grupocb](https://github.com/Taijer97/backend_grupocb).

**Tecnologías:** React 19, TypeScript, Vite 8, Tailwind CSS 4, TanStack Query 5 y React Router 7.

## Inicio rápido

Necesitas Node.js 22.12 o superior y el backend en marcha. Los comandos son para PowerShell y se ejecutan en la carpeta de este repositorio.

1. Instala las dependencias:

   ```powershell
   npm install
   ```

2. Levanta la interfaz:

   ```powershell
   npm run dev
   ```

3. Abre http://localhost:5180.

La interfaz llama siempre a `/api` y Vite redirige esas llamadas al backend, por defecto a `http://localhost:8010`.

### Usar otro backend

Define `API_URL` antes de levantar la interfaz. Por ejemplo, para el backend de prueba con SQLite:

```powershell
$env:API_URL = "http://localhost:8011"
```

```powershell
npm run dev -- --port 5182
```

`API_URL` queda definida en esa ventana de la terminal. Para volver al valor por defecto, abre otra.

> Antes de registrar datos de prueba, confirma a qué backend estás conectado. `.env.demo` y `.env.sqlite` apuntan hoy al puerto 8010, no al 8011 de la demo.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta la interfaz con recarga automática |
| `npm run build` | Revisa los tipos y genera la versión final en `dist/` |
| `npm run lint` | Busca errores comunes con Oxlint |
| `npx tsc -b --noEmit` | Solo revisa los tipos |

`npm run preview` muestra `dist/`, pero no sirve para probar el sistema completo porque no redirige `/api`.

Antes de subir cambios, ejecuta `npm run build` y `npm run lint`.

## Organización del código

```
src/
  App.tsx        rutas
  index.css      estilos, tema oscuro, celular e impresión
  pages/         una pantalla por archivo
  pages/admin/   usuarios, roles, permisos, convenios y eliminados
  components/    piezas compartidas (tablas, menú, ventanas, avisos)
  lib/           lógica compartida
public/          logotipos
```

Archivos de `src/lib` que conviene conocer:

| Archivo | Para qué sirve |
|---|---|
| `api.ts` | Llamadas a la API con la sesión del usuario |
| `auth.tsx` | Inicio y cierre de sesión |
| `permissions.ts` | Qué puede ver y hacer cada rol |
| `menu.ts` | Menú, accesos rápidos y pantalla que corresponde a cada ruta |
| `cache.ts` | Qué datos se guardan en el navegador |
| `realtime.ts` | Actualización en vivo y notificaciones |
| `tabs.tsx` | Pestañas dentro del sistema |
| `types.ts` | Tipos de los datos de la API |
| `company.ts` | Datos de la cooperativa en los documentos impresos |

### Al agregar una pantalla

1. Crea la página en `src/pages`.
2. Agrega su ruta en `App.tsx`. Las hojas para imprimir van fuera del menú, junto a las demás.
3. Agrégala en `lib/menu.ts` con el permiso que necesita. Los números de pantalla de `lib/permissions.ts` deben ser los mismos que en `app/permissions.py` del backend.
4. Pruébala en celular, en tema oscuro y, si se imprime, en la vista previa de impresión.

## Reglas importantes

- **Datos personales:** los DNI, créditos, pagos y préstamos no se guardan en el navegador; solo se guardan catálogos. Revisa `lib/cache.ts` antes de agregar una consulta a esa lista.
- **Permisos:** ocultar un botón no protege nada. El backend debe validar el mismo permiso.
- **Evaluación crediticia:** hay una hoja interna con el cálculo y otra para el socio, que solo muestra el resultado y el crédito propuesto. El cálculo no debe aparecer en la hoja del socio.
- **Descuento de 25 % con 6 cuotas o menos:** la regla está en `CreditEvaluation.tsx` y también en el backend (`credit_eval.py`). Cámbiala en los dos lados.
- **Claves:** no pongas tokens ni contraseñas en este repositorio. Todo lo que se compila aquí lo puede ver cualquier usuario del sistema.

## Producción

1. Genera la versión final:

   ```powershell
   npm run build
   ```

2. Publica el contenido de `dist/` en un servidor web con HTTPS. La cámara para leer boletas solo funciona con HTTPS (o en `localhost`).

3. Configura el servidor para que:
   - envíe `/api` al backend, incluido el WebSocket `/api/ws`;
   - devuelva `index.html` en las demás rutas, para que funcionen los enlaces directos y recargar la página.

`API_URL` solo se usa en desarrollo: en producción, la interfaz y la API deben compartir el mismo dominio.

Ejemplo de Nginx, con el backend en la misma máquina (falta agregar tu dominio y tus certificados):

```nginx
root /var/www/gnsis/dist;

location / {
    try_files $uri /index.html;
}

location /api/ {
    proxy_pass http://127.0.0.1:8010;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_read_timeout 120s;
    client_max_body_size 20m;
}
```
