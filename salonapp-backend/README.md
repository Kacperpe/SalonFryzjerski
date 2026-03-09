# SalonApp Backend

Moduł backendowy dla fryzjerki: OCR ręcznie pisanego kalendarza + baza klientek.

## Stack

- Node.js 20+ / TypeScript 5.3+
- Express.js + SQLite (better-sqlite3) + Kysely
- OpenAI GPT-4o Vision (OCR)
- multer (upload zdjęć) + zod (walidacja)
- vitest (testy)

## Instalacja

```bash
# 1. Klonuj repozytorium
git clone <url> && cd salonapp-backend

# 2. Zainstaluj zależności
npm install

# 3. Skonfiguruj zmienne środowiskowe
cp .env.example .env
# Edytuj .env i wstaw swój OPENAI_API_KEY

# 4. Uruchom serwer deweloperski
npm run dev
```

Serwer startuje na `http://localhost:3001`.

## Testy

```bash
npm test
```

## Endpoints API

### POST /api/upload

Przyjmuje zdjęcie kalendarza, uruchamia OCR, zwraca rozpoznane wizyty.

```bash
curl -X POST http://localhost:3001/api/upload \
  -F "image=@/path/to/calendar.jpg"
```

Odpowiedź:
```json
{
  "job_id": "uuid",
  "appointments": [...],
  "total_found": 3,
  "needs_review": []
}
```

---

### POST /api/upload/confirm

Zatwierdza wizyty po weryfikacji i zapisuje do bazy.

```bash
curl -X POST http://localhost:3001/api/upload/confirm \
  -H "Content-Type: application/json" \
  -d '{
    "job_id": "uuid",
    "appointments": [
      {
        "date": "2025-03-14",
        "time": "10:30",
        "client_name": "Kasia Nowak",
        "phone": "+48601234567",
        "service": "strzyżenie",
        "client_id": null,
        "create_new_client": false
      }
    ]
  }'
```

Odpowiedź `201`:
```json
{
  "saved": 1,
  "new_clients_created": 1,
  "existing_clients_matched": 0,
  "appointment_ids": ["uuid1"]
}
```

---

### GET /api/clients

```bash
# Wszystkie klientki
curl http://localhost:3001/api/clients

# Wyszukiwanie
curl "http://localhost:3001/api/clients?search=kasia"
```

---

### GET /api/clients/:id

```bash
curl http://localhost:3001/api/clients/uuid-klientki
```

---

### POST /api/clients

```bash
curl -X POST http://localhost:3001/api/clients \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "Kasia",
    "last_name": "Nowak",
    "phone": "601234567",
    "notes": "alergia na amoniak"
  }'
```

---

### PUT /api/clients/:id

```bash
curl -X PUT http://localhost:3001/api/clients/uuid-klientki \
  -H "Content-Type: application/json" \
  -d '{ "notes": "woli ciepłe tony" }'
```

---

### GET /api/appointments

```bash
# Wizyty w danym dniu
curl "http://localhost:3001/api/appointments?date=2025-03-14"

# Wizyty klientki
curl "http://localhost:3001/api/appointments?client_id=uuid-klientki"
```

---

### GET /health

```bash
curl http://localhost:3001/health
```

## Struktura projektu

```
src/
├── index.ts                          # Entry point
├── db/                               # Baza danych (SQLite + Kysely)
├── modules/
│   ├── ocr/                          # OCR kalendarza (OpenAI Vision)
│   ├── clients/                      # CRUD klientek + fuzzy matching
│   └── appointments/                 # Wizyty
├── routes/                           # Express routes
├── middleware/                       # Error handler, multer upload
└── utils/                            # Narzędzia (telefon, Levenshtein, błędy)
```
