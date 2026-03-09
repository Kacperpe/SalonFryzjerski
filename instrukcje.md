# SalonApp – Instrukcja dla Agenta Kodowania

## Moduł: Skanowanie Kalendarza (OCR) + Baza Klientów

> **Jak używać tego pliku:**
> Wklej całą zawartość jako kontekst do agenta (Cursor, GitHub Copilot Chat, Claude Code).
> Agent czyta od góry do dołu i implementuje krok po kroku bez dodatkowych pytań.

---

## KONTEKST PROJEKTU

Budujesz **moduł backendowy** aplikacji dla fryzjerki. Zadanie modułu:

1. Przyjąć zdjęcie ręcznie pisanego kalendarza fryzjerskiego
2. Rozpoznać tekst (OCR) i wyekstrahować dane: imię, telefon, datę, godzinę, usługę
3. Sprawdzić czy klientka już istnieje w bazie (po telefonie lub imieniu)
4. Jeśli istnieje – dopasować wizytę do jej rekordu; jeśli nie – stworzyć nowy rekord
5. Zwrócić ustrukturyzowane dane z informacją co rozpoznano i z jaką pewnością

**Nie budujesz** frontendu ani wysyłki SMS – tylko backend + baza + OCR.

---

## STACK TECHNOLOGICZNY

> Obowiązkowy. Nie zmieniaj bez wyraźnej zgody.

| Warstwa | Technologia | Wersja |
|---|---|---|
| Runtime | Node.js | 20+ |
| Język | TypeScript | 5.3+ |
| Framework API | Express.js | 4.18+ |
| Baza danych | SQLite (`better-sqlite3`) | 9.4+ |
| Query builder | Kysely | 0.27+ |
| AI / OCR | OpenAI GPT-4o Vision | API v1 |
| Upload plików | multer | 1.4+ |
| Walidacja | zod | 3.22+ |
| Testy | vitest | 1.3+ |

---

## STRUKTURA PROJEKTU

Utwórz dokładnie tę strukturę:

```
salonapp-backend/
├── src/
│   ├── index.ts                        # Entry point – serwer Express
│   ├── db/
│   │   ├── database.ts                 # Inicjalizacja SQLite + Kysely
│   │   ├── migrations.ts               # CREATE TABLE IF NOT EXISTS
│   │   └── types.ts                    # Typy TypeScript dla tabel DB
│   ├── modules/
│   │   ├── ocr/
│   │   │   ├── ocr.service.ts          # Wysyłanie zdjęcia do OpenAI Vision
│   │   │   ├── ocr.parser.ts           # Parsowanie odpowiedzi AI → dane
│   │   │   └── ocr.prompts.ts          # Prompty dla modelu AI
│   │   ├── clients/
│   │   │   ├── clients.service.ts      # CRUD klientek + fuzzy matching
│   │   │   └── clients.repository.ts   # Zapytania do bazy danych
│   │   └── appointments/
│   │       ├── appointments.service.ts
│   │       └── appointments.repository.ts
│   ├── routes/
│   │   ├── upload.routes.ts            # POST /api/upload
│   │   ├── clients.routes.ts           # GET/POST/PUT /api/clients
│   │   └── appointments.routes.ts
│   ├── middleware/
│   │   ├── errorHandler.ts             # Globalny handler błędów
│   │   └── upload.ts                   # Konfiguracja multer
│   └── utils/
│       ├── phone.utils.ts              # Normalizacja numerów telefonu
│       ├── similarity.utils.ts         # Levenshtein distance
│       └── errors.ts                   # Klasy błędów
├── uploads/                            # Tymczasowe zdjęcia → .gitignore
├── data/
│   └── salon.db                        # Plik SQLite → .gitignore
├── tests/
│   ├── utils.test.ts
│   ├── ocr.test.ts
│   └── clients.test.ts
├── .env                                # Klucze API → .gitignore
├── .env.example                        # Szablon do repozytorium
├── package.json
├── tsconfig.json
└── README.md
```

---

## SCHEMAT BAZY DANYCH

Plik `src/db/migrations.ts` tworzy wszystkie tabele przy starcie serwera.

### Tabela: `clients`

```sql
CREATE TABLE IF NOT EXISTS clients (
  id           TEXT PRIMARY KEY,    -- UUID v4
  first_name   TEXT NOT NULL,
  last_name    TEXT,
  phone        TEXT UNIQUE,         -- Znormalizowany format: +48XXXXXXXXX
  email        TEXT,
  notes        TEXT,                -- Alergie, preferencje fryzjerki
  created_at   TEXT NOT NULL,       -- ISO 8601 string
  updated_at   TEXT NOT NULL
);
```

### Tabela: `appointments`

```sql
CREATE TABLE IF NOT EXISTS appointments (
  id                TEXT PRIMARY KEY,
  client_id         TEXT REFERENCES clients(id),
  appointment_date  TEXT NOT NULL,  -- Format: YYYY-MM-DD
  appointment_time  TEXT NOT NULL,  -- Format: HH:MM (24h)
  service           TEXT,           -- np. "strzyżenie", "koloryzacja"
  price             REAL,
  status            TEXT DEFAULT 'planned',  -- planned|confirmed|cancelled|done
  notes             TEXT,
  raw_text          TEXT,           -- Oryginalny tekst z OCR (debug)
  ai_confidence     REAL,           -- Średnia pewność AI (0.0–1.0)
  source            TEXT DEFAULT 'ocr',  -- ocr | manual
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);
```

### Tabela: `ocr_jobs`

```sql
CREATE TABLE IF NOT EXISTS ocr_jobs (
  id              TEXT PRIMARY KEY,
  status          TEXT DEFAULT 'pending',  -- pending|processing|done|error
  image_path      TEXT NOT NULL,
  raw_ai_response TEXT,                    -- Pełna odpowiedź AI jako JSON string
  parsed_count    INTEGER DEFAULT 0,
  error_message   TEXT,
  created_at      TEXT NOT NULL,
  completed_at    TEXT
);
```

---

## ENDPOINTY API

### `POST /api/upload`

Przyjmuje zdjęcie kalendarza, uruchamia OCR, zwraca rozpoznane wizyty.

**Request:** `multipart/form-data`, pole `image` (jpg/png/heic, max 10MB)

**Response 200:**
```json
{
  "job_id": "550e8400-e29b-41d4-a716-446655440000",
  "appointments": [
    {
      "date": "2025-03-14",
      "time": "10:30",
      "client_name": "Kasia Nowak",
      "phone": "+48601234567",
      "service": "strzyżenie + koloryzacja",
      "notes": "alergia na amoniak",
      "confidence": {
        "date": 0.98,
        "time": 0.95,
        "client_name": 0.87,
        "phone": 0.99,
        "service": 0.78,
        "overall": 0.91
      },
      "matched_client": {
        "id": "existing-uuid",
        "first_name": "Kasia",
        "last_name": "Nowak",
        "phone": "+48601234567",
        "match_type": "phone_exact"
      }
    }
  ],
  "total_found": 3,
  "needs_review": ["wpis nr 2 – niska pewność imienia: 0.58"]
}
```

**Response 400:** brak pliku lub zły format  
**Response 422:** nie udało się sparsować odpowiedzi AI  
**Response 502:** błąd API OpenAI  

---

### `POST /api/upload/confirm`

Zatwierdza wizyty po weryfikacji przez użytkownika i zapisuje je do bazy.

**Request body:**
```json
{
  "job_id": "uuid",
  "appointments": [
    {
      "date": "2025-03-14",
      "time": "10:30",
      "client_name": "Kasia Nowak",
      "phone": "+48601234567",
      "service": "strzyżenie",
      "client_id": "existing-uuid-or-null",
      "create_new_client": false
    }
  ]
}
```

**Response 201:**
```json
{
  "saved": 3,
  "new_clients_created": 1,
  "existing_clients_matched": 2,
  "appointment_ids": ["uuid1", "uuid2", "uuid3"]
}
```

---

### `GET /api/clients`

Parametry: `?search=kasia` (wyszukiwanie po imieniu lub telefonie)  
Response: tablica klientek z liczbą wizyt

### `GET /api/clients/:id`

Response: pełna karta klientki + historia wizyt

### `POST /api/clients`

Body: `{ first_name, last_name?, phone?, email?, notes? }`

### `PUT /api/clients/:id`

Aktualizacja danych klientki.

### `GET /api/appointments`

Parametry: `?date=2025-03-14` lub `?client_id=uuid`  
Response: lista wizyt z dołączonymi danymi klientki

---

## LOGIKA OCR

### `src/modules/ocr/ocr.prompts.ts`

Zdefiniuj i wyeksportuj stałą `CALENDAR_EXTRACTION_PROMPT` z dokładnie tym tekstem:

```
Jesteś asystentem fryzjerki. Analizujesz zdjęcie ręcznie pisanego kalendarza fryzjerskiego.

Wyekstrahuj WSZYSTKIE wpisy wizyt widoczne na zdjęciu.

Dla każdego wpisu zwróć obiekt z polami:
- date: data w formacie YYYY-MM-DD (brak roku = bieżący rok)
- time: godzina w formacie HH:MM (24h)
- client_name: imię i nazwisko klientki (może być tylko imię)
- phone: numer telefonu (oczyść ze spacji i myślników)
- service: rodzaj usługi (strzyżenie, koloryzacja, trwała, manicure itp.)
- notes: wszelkie dodatkowe notatki przy wpisie (alergie, uwagi)
- confidence: obiekt z pewnością 0.0–1.0 dla każdego pola osobno

ZASADY:
1. Jeśli pole nieczytelne lub nieobecne – wartość null i confidence 0.0
2. NIE ZGADUJ – niepewność = confidence poniżej 0.7
3. Skróty usług: "strz." = strzyżenie, "kol." = koloryzacja, "tr." = trwała ondulacja
4. Daty bez roku – użyj bieżącego roku

Zwróć WYŁĄCZNIE poprawny JSON, bez żadnego tekstu przed ani po:
{
  "appointments": [...],
  "calendar_date_context": "jeśli widzisz tytuł strony np. Marzec 2025",
  "total_entries_found": liczba
}
```

---

### `src/modules/ocr/ocr.service.ts`

Funkcja `extractAppointmentsFromImage(imagePath: string)`:

1. Odczytaj plik z dysku jako Buffer
2. Zakoduj do base64
3. Wyślij do OpenAI:

```typescript
const response = await openai.chat.completions.create({
  model: "gpt-4o",
  max_tokens: 4096,
  messages: [{
    role: "user",
    content: [
      { type: "text", text: CALENDAR_EXTRACTION_PROMPT },
      {
        type: "image_url",
        image_url: {
          url: `data:image/jpeg;base64,${base64}`,
          detail: "high"  // KRYTYCZNE: "high" dla lepszego OCR pisma ręcznego
        }
      }
    ]
  }]
});
```

4. Przekaż odpowiedź do `parseOcrResponse()`
5. Po zakończeniu usuń plik: `fs.unlinkSync(imagePath)`
6. Zaktualizuj rekord `ocr_jobs`: status `done` lub `error`

---

### `src/modules/ocr/ocr.parser.ts`

Funkcja `parseOcrResponse(rawResponse: string): ParsedAppointment[]`:

1. Wyczyść tekst – usuń ewentualne ` ```json ``` ` jeśli model je dodał
2. `JSON.parse()` – jeśli błąd, rzuć `OcrParseError` z oryginalnym tekstem
3. Zwaliduj przez Zod schema:

```typescript
const AppointmentSchema = z.object({
  date: z.string().nullable(),
  time: z.string().nullable(),
  client_name: z.string().nullable(),
  phone: z.string().nullable(),
  service: z.string().nullable(),
  notes: z.string().nullable(),
  confidence: z.object({
    date: z.number().min(0).max(1),
    time: z.number().min(0).max(1),
    client_name: z.number().min(0).max(1),
    phone: z.number().min(0).max(1),
    service: z.number().min(0).max(1),
  })
});
```

4. Oblicz `overall_confidence` – wzór ważony:
   - `phone × 0.30 + date × 0.25 + time × 0.25 + client_name × 0.20`

5. Zwróć `ParsedAppointment[]`

---

## ALGORYTM ROZPOZNAWANIA KLIENTEK

Funkcja `findOrSuggestClient(name: string | null, phone: string | null)` w `clients.service.ts`.

Wykonuj kroki **w tej kolejności** – zatrzymaj się przy pierwszym dopasowaniu:

| Krok | Warunek | match_type | confidence |
|---|---|---|---|
| 1 | Telefony identyczne po normalizacji | `phone_exact` | 1.00 |
| 2 | Telefony różnią się ostatnimi 2 cyframi | `phone_fuzzy` | 0.85 |
| 3 | Imię + nazwisko identyczne (lowercase, bez polskich znaków) | `name_exact` | 0.95 |
| 4 | Tylko imię pasuje | `name_partial` | 0.70 |
| 5 | Levenshtein ≤ 2 znaki między imionami | `name_fuzzy` | 0.60 |
| 6 | Brak dopasowania | `null` – zaproponuj nową klientkę | – |

---

### `src/utils/phone.utils.ts`

Funkcja `normalizePhone(phone: string): string`:

```
"+48 601 234 567"  →  "+48601234567"
"601234567"        →  "+48601234567"
"0601234567"       →  "+48601234567"
"48601234567"      →  "+48601234567"

Algorytm:
1. Usuń wszystko oprócz cyfr i "+"
2. Jeśli zaczyna się od "0"        → zamień na "+48"
3. Jeśli ma 9 cyfr bez prefixu     → dodaj "+48"
4. Jeśli zaczyna się od "48" bez "+" → dodaj "+"
```

---

### `src/utils/similarity.utils.ts`

Zaimplementuj standardowy algorytm `levenshteinDistance(a: string, b: string): number`.

---

## KLASY BŁĘDÓW

Plik `src/utils/errors.ts`:

```typescript
export class OcrParseError extends Error {
  constructor(message: string, public rawResponse: string) {
    super(message);
    this.name = 'OcrParseError';
  }
}

export class DatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class OpenAiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OpenAiError';
  }
}
```

Middleware `src/middleware/errorHandler.ts` mapuje błędy na kody HTTP:

| Klasa błędu | Kod HTTP |
|---|---|
| `ValidationError` | 400 |
| `OcrParseError` | 422 |
| `OpenAiError` | 502 |
| `DatabaseError` | 500 |
| Wszystkie inne | 500 |

Format odpowiedzi błędu:
```json
{
  "error": {
    "type": "OcrParseError",
    "message": "Nie udało się sparsować odpowiedzi AI",
    "details": "Unexpected token < at position 0"
  }
}
```

---

## KONFIGURACJA

### `.env.example`

```env
# OpenAI
OPENAI_API_KEY=sk-proj-...

# Serwer
PORT=3001
NODE_ENV=development

# Baza danych
DATABASE_PATH=./data/salon.db

# Upload
UPLOAD_DIR=./uploads
MAX_FILE_SIZE_MB=10
```

### `src/index.ts`

- `express.json()` middleware
- `cors()` z `origin: *` dla development
- Podpięcie routerów pod `/api/...`
- Globalny `errorHandler` na samym końcu
- Nasłuch na `PORT` z `.env`
- Przy starcie wywołaj `runMigrations()` – baza musi być gotowa przed przyjęciem requestów

### `src/db/database.ts`

Po inicjalizacji SQLite ustaw WAL mode:
```typescript
db.pragma('journal_mode = WAL');
```

---

## PACKAGE.JSON

```json
{
  "dependencies": {
    "express": "^4.18.0",
    "better-sqlite3": "^9.4.0",
    "kysely": "^0.27.0",
    "openai": "^4.28.0",
    "multer": "^1.4.5-lts.1",
    "zod": "^3.22.0",
    "dotenv": "^16.4.0",
    "cors": "^2.8.5",
    "uuid": "^9.0.0"
  },
  "devDependencies": {
    "typescript": "^5.3.0",
    "@types/express": "^4.17.21",
    "@types/better-sqlite3": "^7.6.8",
    "@types/multer": "^1.4.11",
    "@types/cors": "^2.8.17",
    "@types/uuid": "^9.0.7",
    "vitest": "^1.3.0",
    "tsx": "^4.7.0"
  },
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "test": "vitest run",
    "test:watch": "vitest"
  }
}
```

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "CommonJS",
    "lib": ["ES2022"],
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "tests"]
}
```

---

## TESTY – WYMAGANE PRZYPADKI

### `tests/utils.test.ts`

```
normalizePhone("+48 601 234 567") === "+48601234567"
normalizePhone("601234567")       === "+48601234567"
normalizePhone("0601234567")      === "+48601234567"
levenshteinDistance("Kasia", "Kasiu") === 1
levenshteinDistance("Anna", "Anna")   === 0
```

### `tests/ocr.test.ts`

```
parseOcrResponse(poprawny JSON)              → zwraca ParsedAppointment[]
parseOcrResponse(JSON w backtickach)         → działa po oczyszczeniu
parseOcrResponse(niepoprawny JSON)           → rzuca OcrParseError
parseOcrResponse({ appointments: [] })       → zwraca []
overall_confidence = phone*0.3 + date*0.25 + time*0.25 + name*0.2  → weryfikuj wzór
```

### `tests/clients.test.ts`

```
findOrSuggestClient(tel identyczny)          → match_type: "phone_exact"
findOrSuggestClient(tel różni się 2 cyframi) → match_type: "phone_fuzzy"
findOrSuggestClient(imię + nazwisko zgodne)  → match_type: "name_exact"
findOrSuggestClient(imię z literówką Levenshtein≤2) → match_type: "name_fuzzy"
findOrSuggestClient(brak dopasowania)        → null
```

---

## KOLEJNOŚĆ IMPLEMENTACJI

Implementuj **krok po kroku**. Nie przechodź do następnego kroku zanim bieżący nie działa.

### Krok 1 – Setup projektu
- `npm init`, install wszystkich zależności
- `tsconfig.json`, `.env.example`, `.gitignore`
- Pusta struktura folderów `src/`

### Krok 2 – Baza danych
- `src/db/types.ts` – typy TypeScript
- `src/db/database.ts` – Kysely + better-sqlite3 + WAL mode
- `src/db/migrations.ts` – wszystkie `CREATE TABLE IF NOT EXISTS`
- Weryfikacja: uruchom skrypt, sprawdź czy `salon.db` powstał z tabelami

### Krok 3 – Utils i testy
- `src/utils/errors.ts`
- `src/utils/phone.utils.ts`
- `src/utils/similarity.utils.ts`
- `tests/utils.test.ts` → `npm test` musi przejść

### Krok 4 – Moduł klientek
- `clients.repository.ts` – findById, findByPhone, searchByName, create, update, list
- `clients.service.ts` – findOrSuggestClient, createClient, updateClient
- `tests/clients.test.ts` → `npm test` musi przejść

### Krok 5 – Moduł OCR
- `ocr.prompts.ts` – stała `CALENDAR_EXTRACTION_PROMPT`
- `ocr.parser.ts` – Zod schema + `parseOcrResponse()` + liczenie confidence
- `ocr.service.ts` – `extractAppointmentsFromImage()` + wywołanie OpenAI
- `tests/ocr.test.ts` – testy parsera **bez** realnego wywołania API (użyj mocka)

### Krok 6 – Moduł wizyt
- `appointments.repository.ts` – create, findByDate, findByClientId
- `appointments.service.ts` – `confirmAppointments()` łączące OCR z bazą

### Krok 7 – Routes i serwer
- `middleware/upload.ts` – multer: folder `uploads/`, max 10MB, jpg/png/heic
- `middleware/errorHandler.ts`
- `routes/upload.routes.ts` – `POST /api/upload` + `POST /api/upload/confirm`
- `routes/clients.routes.ts`
- `routes/appointments.routes.ts`
- `src/index.ts` – złożenie wszystkiego

### Krok 8 – Test E2E
- `npm run dev` – serwer startuje bez błędów na porcie 3001
- `POST /api/upload` z przykładowym zdjęciem – zwraca JSON z wizytami
- `POST /api/upload/confirm` – wizyty zapisane do bazy
- `GET /api/clients?search=kasia` – klientka widoczna
- Drugie wgranie tego samego zdjęcia – klientka rozpoznana, **brak duplikatu**

---

## WAŻNE ZASADY

**Bezpieczeństwo:**
- `.env`, `data/`, `uploads/` muszą być w `.gitignore`
- Po zakończeniu OCR usuń plik zdjęcia: `fs.unlinkSync(imagePath)`
- Waliduj typ i rozmiar pliku w multer PRZED wysłaniem do OpenAI

**Kod:**
- TypeScript `strict: true` – brak `any`, wszystkie typy jawne
- Nie używaj Prisma ani TypeORM – tylko Kysely
- Logowanie: `console.log` z timestampem – bez zewnętrznych bibliotek loggera w MVP

**OpenAI:**
- Zawsze używaj `detail: "high"` w `image_url` – krytyczne dla jakości OCR
- Przy błędzie 429 (rate limit) zwróć HTTP 502 z czytelnym komunikatem

---

## CHECKLISTA KOŃCOWA

Przed oddaniem kodu potwierdź każdy punkt:

- [ ] `npm run dev` startuje bez błędów na porcie 3001
- [ ] `npm test` – wszystkie testy zielone, 0 failed
- [ ] `POST /api/upload` z jpg → zwraca JSON z `appointments[]`
- [ ] `POST /api/upload/confirm` → wizyty i klientki zapisane do bazy
- [ ] `GET /api/clients?search=kasia` → zwraca dopasowane wyniki
- [ ] Drugie wgranie z tym samym telefonem → klientka rozpoznana, **brak duplikatu w bazie**
- [ ] `salon.db` zawiera tabele `clients`, `appointments`, `ocr_jobs`
- [ ] `.env` nie jest w repozytorium
- [ ] `tsc --noEmit` – zero błędów TypeScript
- [ ] `README.md` zawiera instrukcję instalacji i przykłady curl dla każdego endpointu

---

## NASTĘPNY ETAP (poza zakresem tego pliku)

Po ukończeniu tego modułu kolejny krok to **Scheduler przypomnień**:
- Zadanie cykliczne (node-cron) sprawdzające wizyty na `dziś + 2 dni`
- Wysyłka SMS przez SMSAPI.pl
- Wysyłka email przez Brevo (SendinBlue)
- Logowanie każdej wysłanej wiadomości do bazy