# Stockwise

Panel SaaS multiempresa para minimercados, almacenes y pequeñas tiendas: inventario, entradas, salidas, registro de mermas y alertas de reposición. Está construido con Next.js, React, TypeScript, Tailwind CSS, Firebase Authentication y Cloud Firestore; puede desplegarse en Vercel.

## Requisitos

- Node.js 20 o superior
- npm
- Proyecto de Firebase con **Authentication (correo y contraseña)** y **Cloud Firestore** habilitados

## Iniciar en modo demo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Si no se configuran las variables de Firebase, se carga un espacio de demostración con productos de ejemplo. El inventario demo se guarda en el navegador y el selector superior permite probar los permisos visuales de administrador y operador. Este modo no es autenticación real.

## Conectar Firebase

1. Registra una aplicación web en Firebase y habilita inicio de sesión con correo y contraseña.
2. Copia `.env.example` como `.env.local` y completa los valores de configuración web del proyecto.
3. Publica las reglas incluidas en `firestore.rules` en Firebase Console o con Firebase CLI.
4. Reinicia el servidor de desarrollo.
5. Crea la primera cuenta desde la pantalla de registro. Esa cuenta crea la empresa y obtiene el rol `admin`.

Las cuentas se guardan en `users/{uid}`. El catálogo y los movimientos viven en `organizations/{orgId}/products/{productId}` y `organizations/{orgId}/movements/{movementId}`. Las reglas aíslan cada empresa: los administradores gestionan el catálogo y los operadores pueden registrar movimientos de stock. Para dar de alta un operador, crea su usuario en Firebase Authentication y un perfil `users/{uid}` con el `orgId` de la empresa y `role: "operator"`; hazlo solo desde un proceso administrativo confiable, nunca desde el navegador de un usuario.

Los cambios de inventario se sincronizan con listeners de Firestore. Cuando un producto cruza el nivel mínimo, la aplicación agrega una alerta en la sesión activa y envía una notificación del navegador si el usuario concedió permiso. Las notificaciones del navegador requieren que la aplicación esté abierta; para notificaciones push cuando está cerrada, agrega Firebase Cloud Messaging y un proceso backend confiable.

## Comandos

```bash
npm run dev
npm run lint
npm run build
npm start
```

## Despliegue en Vercel

Importa el proyecto en Vercel, configura las mismas variables `NEXT_PUBLIC_FIREBASE_*` del entorno de producción y despliega. Configura también las URL autorizadas en Firebase Authentication para el dominio publicado.
