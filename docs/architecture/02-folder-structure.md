# Folder Structure - Folder Controller

## 1. Monorepo Layout

We use a monorepo so that shared-types, shared-validation, and shared-security 
are reused across web, api, and agent. Same validation rules, same TypeScript 
types, same crypto helpers - fewer bugs.

folder-controller/
  apps/
    web/              (React frontend)
    api/              (Node.js backend)
    windows-agent/    (Windows Service agent)
  packages/
    shared-types/
    shared-validation/
    shared-security/
  infrastructure/
    docker/
    deployment/
    monitoring/
  docs/
  scripts/
  .gitignore
  .nvmrc
  package.json
  README.md

## 2. Web App Structure (apps/web/)

apps/web/
  public/
  src/
    app/                  App bootstrap, providers, global setup
    components/           Reusable UI components (Button, Modal, etc.)
    pages/                Route-level pages
    layouts/              AuthLayout, DashboardLayout, SettingsLayout
    routes/               React Router config + ProtectedRoute
    services/             Axios clients, API wrappers
    hooks/                Custom hooks (useAuth, useSocket)
    context/              React contexts (AuthContext, SocketContext)
    features/             Feature-based folders
      auth/
      dashboard/
      devices/
      folders/
      files/
      ai/
      recovery/
      activity/
      sharing/
      security/
      notifications/
    utils/                Formatting, helpers
    main.jsx
    App.jsx
  vite.config.js
  tailwind.config.js
  .env.example
  package.json

## 3. Backend Structure (apps/api/)

apps/api/
  src/
    config/               env.js, database.js, redis.js, logger.js
    models/               Mongoose schemas
    routes/               /api/v1/* route files
    controllers/          HTTP handlers only
    services/             Business logic
    repositories/         DB access layer
    middleware/           auth, tenant, validate, rateLimit, error
    validators/           Zod schemas
    sockets/
      webSocketServer.js
      agentSocket.js      /agent namespace
      clientSocket.js     /client namespace
    jobs/                 BullMQ processors
    security/
      encryption.js       AES-256-GCM
      keyManager.js       Envelope encryption
      jwt.js
      password.js         Argon2id
      otp.js
      pathValidator.js
    integrations/
      gemini/
      email/              Nodemailer
      whatsapp/           Meta / Twilio
      antivirus/          ClamAV
      objectStorage/      S3/R2
    utils/
    app.js
    server.js
  tests/
  .env.example
  package.json

## 4. Windows Agent Structure (apps/windows-agent/)

apps/windows-agent/
  src/
    service/
      install.js          node-windows installer
      uninstall.js
      agentService.js
    connection/
      wsClient.js
      reconnect.js
      auth.js             Handshake
    monitoring/
      chokidarWatcher.js
      reconciliation.js
    filesystem/
      operations.js       read/write/rename/copy/move/delete
      pathGuard.js        Path traversal prevention
      acl.js              Windows ACL operations
    backup/
    recovery/
    security/
      commandVerifier.js  Signature + nonce check
      nonceStore.js
    encryption/
    sync/
      offlineQueue.js
      conflictResolver.js
    commands/
      registry.js         Command allowlist
      handlers/           One file per command
    logging/
    config/
    utils/
    index.js
  config.example.json
  package.json

## 5. Packages (Shared Code)

packages/
  shared-types/           TypeScript types / JSDoc typedefs
  shared-validation/      Zod schemas used by frontend + backend
  shared-security/        Crypto helpers (HMAC, AES wrappers)

## 6. Infrastructure

infrastructure/
  docker/
    api.Dockerfile
    web.Dockerfile
    docker-compose.yml    Local dev environment
  deployment/
    nginx/                Nginx configs
    pm2/                  PM2 ecosystem config
  monitoring/
    prometheus/
    grafana/

## 7. Rules

- Controllers = thin. Only HTTP in/out. Business logic in services.
- Services = logic. No DB calls directly. Use repositories.
- Repositories = DB. Only place Mongoose is called.
- Validators = Zod. Every endpoint has a validator.
- Never mix layers. Frontend never touches DB. Agent never touches cloud DB.