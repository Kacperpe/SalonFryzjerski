# SalonApp – Aplikacja dla Salonu Fryzjerskiego

System zarządzania salonem fryzjerskim z automatycznym OCR kalendarza wizyt.

## 🎯 Funkcje

- **OCR kalendarza** – wrzuć zdjęcie kalendarza papierowego, AI wyciągnie wizyty
- **Baza klientek** – fuzzy matching po imieniu i telefonie (Levenshtein)
- **Multi AI** – Gemini (darmowy), OpenAI GPT-4o, LM Studio (lokalny model)
- **Rate limiting** – automatyczne ograniczanie zapytań dla Gemini free tier
- **Frontend** – prosty drag & drop interface, działa na telefonie

## 🏗️ Stack

**Backend:**
- Node.js 24+ + TypeScript 5.3+
- Express 4.18+
- SQLite (better-sqlite3 v12.6.2) + Kysely
- OpenAI SDK (dla wszystkich providerów)
- Gemini 2.5 Flash, OpenAI GPT-4o, LM Studio
- Vitest (22 testy, wszystkie ✅)

**Frontend:**
- Vanilla JS, zero dependencies
- Single-file HTML

## 📦 Instalacja

### Backend

```bash
cd salonapp-backend
npm install
```

### Konfiguracja `.env`

```bash
cp .env.example .env
```

Edytuj `.env` i wybierz OCR provider:

#### Opcja A – Gemini (darmowy, polecany)

```env
OCR_PROVIDER=gemini
GEMINI_API_KEY=<Twój klucz z https://aistudio.google.com/apikey>
GEMINI_MODEL=gemini-2.5-flash
GEMINI_RPM=5   # 5 zapytań/min (darmowy tier)
GEMINI_RPD=20  # 20 zapytań/dzień (darmowy tier)
```

**Limity free tier:**
- 20 zapytań/dzień
- 5 zapytań/minutę
- Rate limiter automatycznie czeka gdy RPM przekroczone

#### Opcja B – LM Studio (lokalny, offline)

```env
OCR_PROVIDER=lmstudio
LMSTUDIO_URL=http://127.0.0.1:1234/v1
LMSTUDIO_MODEL=allenai/olmocr-2-7b
```

**Wymogi:**
- Zainstaluj [LM Studio](https://lmstudio.ai/)
- Pobierz model OCR z obsługą obrazów:
  - `allenai/olmocr-2-7b` (OCR, ~5 GB)
  - `qwen2.5-vl-7b-instruct` (chat + OCR, ~5 GB)
  - `minicpm-v-2_6` (chat + OCR, ~6 GB)
- Załaduj model i uruchom serwer na porcie 1234

#### Opcja C – OpenAI (płatny)

```env
OCR_PROVIDER=openai
OPENAI_API_KEY=<Twój klucz z https://platform.openai.com/api-keys>
```

### Uruchom serwer

```bash
npm run dev
```

Backend działa na [http://localhost:3001](http://localhost:3001).

## 🌐 Dostęp przez telefon

1. **Otwórz port w firewallu** (w PowerShell jako Administrator):

```powershell
netsh advfirewall firewall add rule name="SalonApp 3001" dir=in action=allow protocol=TCP localport=3001
```

2. **Znajdź IP komputera:**

```powershell
ipconfig | Select-String "IPv4"
```

3. **Otwórz na telefonie** (w tej samej sieci Wi-Fi):

```
http://192.168.1.10:3001
```

## 🧪 Testy

```bash
npm test
```

**Wynik:** 22/22 testy ✅

## 📂 Struktura projektu

```
SalonApp/
├── salonapp-backend/
│   ├── src/
│   │   ├── index.ts                  # Entry point
│   │   ├── db/
│   │   │   ├── database.ts           # Kysely + SQLite (WAL mode)
│   │   │   ├── migrations.ts         # CREATE TABLE IF NOT EXISTS
│   │   │   └── types.ts              # TypeScript interfaces
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts       # Global error handler
│   │   │   └── upload.ts             # Multer config (10MB max)
│   │   ├── modules/
│   │   │   ├── appointments/
│   │   │   │   ├── appointments.repository.ts
│   │   │   │   └── appointments.service.ts   # confirmAppointments()
│   │   │   ├── clients/
│   │   │   │   ├── clients.repository.ts
│   │   │   │   └── clients.service.ts        # 6-step fuzzy matching
│   │   │   └── ocr/
│   │   │       ├── ocr.parser.ts             # Zod schema + weighted confidence
│   │   │       ├── ocr.prompts.ts            # System prompt dla OCR
│   │   │       ├── ocr.service.ts            # Multi-provider (Gemini/OpenAI/LMStudio)
│   │   │       └── rate-limiter.ts           # In-memory RPM/RPD limiter
│   │   ├── routes/
│   │   │   ├── appointments.routes.ts
│   │   │   ├── clients.routes.ts
│   │   │   └── upload.routes.ts              # POST /api/upload, POST /api/upload/confirm
│   │   └── utils/
│   │       ├── errors.ts                     # Custom error classes
│   │       ├── phone.utils.ts                # normalizePhone() (PL)
│   │       └── similarity.utils.ts           # levenshteinDistance()
│   ├── tests/
│   │   ├── clients.test.ts
│   │   ├── ocr.test.ts
│   │   └── utils.test.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
├── salonapp-frontend/
│   └── index.html                    # Single-file UI
├── .gitignore
└── README.md
```

## 🔌 API Endpoints

### Upload & OCR

**POST** `/api/upload`
- Body: `multipart/form-data` z polem `calendar` (JPG/PNG/HEIC, max 10MB)
- Response: `{ job_id, appointments: [...], calendar_date_context, total_entries_found }`

**POST** `/api/upload/confirm`
- Body: `{ job_id, appointments: [...] }`
- Response: `{ saved, new_clients_created, existing_clients_matched, appointment_ids }`

### Klientki

**GET** `/api/clients?search=kasia`
- Response: `[{ id, first_name, last_name, phone, email, notes, ... }]`

**GET** `/api/clients/:id`
- Response: `{ client, appointments: [...] }`

**POST** `/api/clients`
- Body: `{ first_name, last_name?, phone?, email?, notes? }`

**PUT** `/api/clients/:id`
- Body: `{ first_name?, last_name?, phone?, email?, notes? }`

### Wizyty

**GET** `/api/appointments?date=2026-03-15` (opcjonalnie `client_id`)
- Response: `[{ id, client_id, appointment_date, appointment_time, service, ... }]`

### Status

**GET** `/health`
- Response: `{ status: "ok", timestamp }`

**GET** `/api/status`
- Response Gemini: `{ provider: "gemini", rpm_used, rpm_limit, rpd_used, rpd_limit }`
- Response LM Studio: `{ provider: "lmstudio", url, model }`

## 🧠 Algorytm Matching Klientek (6 kroków)

`findOrSuggestClient(name, phone)` – hierarchiczny fuzzy matching:

1. **Phone exact** (1.0) – dokładny match telefonu po normalizacji
2. **Phone fuzzy** (0.85) – match po pierwszych/ostatnich 6 cyfrach
3. **Name exact** (0.95) – case-insensitive exact match
4. **Name partial** (0.70) – jedno imię zawiera drugie jako substring
5. **Name Levenshtein** (0.60) – odległość edycyjna ≤ 2
6. **No match** – null (frontend oferuje utworzenie nowej)

## 📊 Formula Confidence

Dla każdej wizyty:

```
overall_confidence = phone×0.30 + date×0.25 + time×0.25 + client_name×0.20
```

## 🐛 Rozwiązane problemy

- ✅ `better-sqlite3` v9.4.0 brak prebuilds dla Node 24 → upgrade do v12.6.2
- ✅ LM Studio ECONNREFUSED → czytelny komunikat błędu
- ✅ Rate limiter – auto-wait RPM, hard error RPD
- ✅ Frontend `window.location.origin` = `file://` → fallback `localhost:3001`
- ✅ Model `olmocr-2-7b` nie zwraca `confidence` → domyślna wartość 0.5
- ✅ Model zwraca `null` w `date`/`time` → nullable w całej ścieżce

## 📝 Licencja

MIT

## 👤 Autor

Kacper
