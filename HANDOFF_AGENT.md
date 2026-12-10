# Handoff & Contexto Completo — Proyecto `cv-hunter` (Pipeline Agéntico de Postulación & CV ATS HITL)

> **Directiva para el Agente que continúa este proyecto:** Lee este archivo completo antes de escribir código o proponer cambios. Aquí tienes el contexto arquitectónico, el estado exacto de lo ya construido y probado, la infraestructura del VPS y los siguientes pasos inmediatos con el usuario (**Salomón Montilla Luna**).

---

## 1. Objetivo del Proyecto

Sistema personal (uso individual, modular para escalar a multi-usuario en el futuro) para **automatizar el descubrimiento de vacantes, evaluación de compatibilidad, generación de hojas de vida en PDF ATS-friendly adaptadas a cada oferta (ES/EN) y seguimiento CRM** mediante un **bot privado de Telegram (Human-in-the-Loop)**.

### Reglas de Negocio y Seguridad (No negociables)
1. **Cero Auto-Apply masivo / cero bypass de CAPTCHAs o anti-bot:** No automatizar formularios con bots headless en LinkedIn, Computrabajo o Indeed para evitar bloqueos de cuenta.
2. **Veracidad absoluta en el CV:** La IA **jamás** inventa experiencia, cargos, métricas ni tecnologías que no estén en `src/config/masterProfile.ts`. Solo selecciona, reordena y redacta logros reales usando el vocabulario/keywords de la vacante en su idioma (`es` o `en`).
3. **PDF ATS-Friendly de 1 sola página:** 1 columna limpia estilo Harvard / Jake's Resume (`pdfkit`, acento `#1B365D`, texto 100% seleccionable, fechas alineadas a la derecha, sin desbordar a página 2).
4. **Cero secretos en Git:** Todas las credenciales van en `.env` (ignorado en `.gitignore`) y en variables de entorno de Coolify/VPS.
5. **Seguridad del Bot de Telegram:** Validar estrictamente `x-telegram-bot-api-secret-token` (con `crypto.timingSafeEqual`) y `chat.id === TELEGRAM_CHAT_ID` (chat privado personal de Salomón).

---

## 2. Perfil Objetivo del Usuario (Ya cargado en `src/config/masterProfile.ts`)

* **Candidato:** Salomón Montilla Luna (`salomontilla@outlook.com` | `linkedin.com/in/salomon-montilla-luna` | `github.com/salomontilla` | `fabsoft.app`).
* **Búsqueda objetivo:**
  * **Modalidad:** Remoto (`remoteOnly: true`).
  * **Nivel:** Junior / Entry-Level / Associate / Intern / Software Engineer / Full-Stack / Backend / AI Automation Engineer.
  * **Idiomas:** Español (Nativo) e Inglés (Profesional / Técnico) — el PDF se genera automáticamente en el idioma de cada vacante.
* **Diferenciales reales que deben destacarse:**
  * **CEO & Founder — FabSoft (`fabsoft.app`)** (`2025 – Present`): Lidera fábrica de software y automatización con IA (*SpartanBot*, *Xeiva*, *Pipeline Agéntico HITL de Redes Sociales*, *Asopagos*).
  * **Tech Lead of Software Factory — Corporación Universitaria Autónoma del Cauca** (`2026 – Present`) y **Technical Assistant** (`2025 – 2026`): *TransfoEdu* (homologaciones con IA), *Consultorio Jurídico*, *Educación Continua*, *CitasMed*.
  * **Formación:** Ingeniería de Software y Computación (Uniautónoma del Cauca, `2024 – 2027`) y Tecnólogo en Análisis y Desarrollo de Software (SENA, `2024 – 2026`).

---

## 3. Qué ya está Construido y Verificado al 100%

El proyecto vive en `/Users/salomontilla/Fabrica_Software/cv-hunter` (aún **sin `git init` ni push a GitHub**).

### Estado de verificación actual
* `npm run build` (`tsc` strict, ESM `NodeNext`): **0 errores**.
* `npm test` (Vitest): **4 suites / 17 pruebas pasando**.
* `npm run preview:cv`: genera 2 PDFs reales de **1 sola página exacta** validados visualmente en `preview-output/`:
  * `preview-output/CV_Salomon_Montilla_Demo_ES.pdf`
  * `preview-output/CV_Salomon_Montilla_Demo_EN.pdf`

### Arquitectura de Archivos Implementada
```text
cv-hunter/
├── migrations/
│   └── 001_initial_schema.sql      # Enum application_status, job_offers (dedup external_hash, followup_at), schema_migrations, trigger updated_at
├── src/
│   ├── config/
│   │   ├── env.ts                  # Validación Zod (OPENROUTER_TEXT_MODEL=google/gemini-3.5-flash-lite)
│   │   └── masterProfile.ts        # Perfil Maestro 100% verídico de Salomón
│   ├── db/
│   │   ├── pool.ts                 # Pool PostgreSQL
│   │   ├── migrate.ts              # Runner idempotente de migraciones
│   │   └── jobsRepository.ts       # CRUD, SHA-256 external_hash dedup, follow-ups a 5 días, resumen CRM
│   ├── ai/
│   │   ├── openrouter.ts           # Cliente OpenRouter con fallback auto-reparable (3.5-flash-lite -> 3.8-flash -> 3.1-flash-lite -> auto)
│   │   ├── schemas.ts              # Esquemas Zod para Scoring y Tailored CV
│   │   ├── scoringAgent.ts         # Match Score 0–100%, detección idioma ES/EN, fortalezas y gaps
│   │   └── tailorAgent.ts          # Adapta CV (ES/EN), cover letter/DM reclutador y 3 Q&A; soporta /corregir
│   ├── pdf/
│   │   └── atsResumeGenerator.ts   # Generador PDFKit 1 página ATS + buildResumeFilename()
│   ├── sourcing/
│   │   └── publicJobBoards.ts      # Remotive, RemoteOK, Arbeitnow, Greenhouse boards + pre-filtro Jr/Entry remoto + fetchJobFromUrl (anti-SSRF)
│   ├── telegram/
│   │   ├── telegramClient.ts       # Bot API client con sendDocument (FormData+Blob nativo Node 22)
│   │   └── handlers.ts             # /vacante, /buscar, /pendientes, /pipeline, /corregir, /cancel, /help + botones CRM
│   ├── pipeline/
│   │   └── processJob.ts           # Orquestación completa Score -> Tailor -> PDF -> Telegram
│   ├── scheduler/
│   │   └── cron.ts                 # Cron de búsqueda (opcional) + cron diario de recordatorios follow-up a 5 días
│   ├── scripts/
│   │   ├── checkConnections.ts     # npm run check (Postgres, OpenRouter, Telegram)
│   │   └── previewCv.ts            # npm run preview:cv
│   └── index.ts                    # Fastify server (/health, /webhooks/telegram) + migraciones en arranque
├── tests/                          # 4 suites Vitest (17 tests pasando)
├── Dockerfile                      # Multi-stage node:22-slim
├── docker-compose.yml              # Stack aislado app + postgres:17-alpine listo para Coolify
├── .env.example                    # Plantilla de variables sin secretos
└── .gitignore
```

---

## 4. Infraestructura Disponible en el VPS (Auditoría Previa)

* **Servidor:** `vps-fabsoft` (`159.203.2.46`), Ubuntu 24.04.5 LTS, 2 vCPU, 7.8 GiB RAM (~4.4 GiB disponibles), 125 GiB disco libre.
* **Orquestador:** **Coolify v4.7.6** + **Traefik v3.7** (`coolify-proxy`) en puertos `80`/`443` con Let's Encrypt automático.
* **Dominio base:** `fabsoft.app` → subdominio planeado para este proyecto: **`https://cv.fabsoft.app`** (registro DNS `A` → `159.203.2.46` en **DNS Only / nube gris** en Cloudflare).
* **Protocolo con el VPS:** El usuario utiliza otro agente conectado directamente al VPS para desplegar; cuando se requiera acción en el VPS, entregarle un **prompt claro y puntual** (sin exponer secretos en logs) o configurar CI/CD con GitHub Actions igual que en `redes-fabsoft`.
* **Proveedores ya activos:** El usuario ya tiene cuenta y clave de **OpenRouter** (`OPENROUTER_API_KEY`).

---

## 5. Pendientes Inmediatos (Siguiente Sesión)

### Paso 1: Revisión del Diseño del CV y Credenciales Locales
1. Confirmar con Salomón si aprueba el layout/contenido de `preview-output/CV_Salomon_Montilla_Demo_ES.pdf` y `EN.pdf` o si desea ajustes antes de desplegar.
2. Solicitar/configurar en `.env` local (nunca subir a Git):
   * `TELEGRAM_BOT_TOKEN` (nuevo bot privado creado en `@BotFather`, distinto al de redes).
   * `TELEGRAM_CHAT_ID` (ID personal positivo de Salomón).
   * `TELEGRAM_WEBHOOK_SECRET` (`openssl rand -hex 24`).
   * `OPENROUTER_API_KEY` (reutilizando su clave existente).
3. Verificar conectividad con `npm run check`.

### Paso 2: Repositorio GitHub + Despliegue en VPS (`https://cv.fabsoft.app`)
1. Inicializar Git (`git init -b main`), verificar cero secretos staged y hacer push al nuevo repositorio de GitHub que indique el usuario.
2. Verificar DNS `dig +short cv.fabsoft.app` → `159.203.2.46` (nube gris).
3. Entregar prompt de despliegue para el agente del VPS (Coolify + Docker Compose `app` + `db`, verificar `https://cv.fabsoft.app/health`, correr `npm run check:prod` en el contenedor y registrar webhook de Telegram con `secret_token`).
4. Probar en vivo en Telegram: `/vacante <url o texto>` y `/buscar`.

### Paso 3: Roadmap Fase 2 / v1.1 (cuando el MVP esté validado en vivo)
* **Ingesta por alertas de correo (IMAP/Gmail App Password):** para ingerir automáticamente alertas nativas de **LinkedIn, Computrabajo, ElEmpleo, Magneto e Indeed** sin scraping ni riesgo de bloqueo.
* **Envío automático de correo (SMTP/Gmail):** botón `📧 Enviar Correo` cuando la vacante incluye `contact_email` (con el PDF ATS adjunto).
* **Expandir `GREENHOUSE_BOARDS`** y sumar conectores a **Lever / Ashby** con empresas tech LATAM/remotas objetivo de Salomón.
