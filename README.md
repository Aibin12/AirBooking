# AirBooking — Full-Stack Flight Booking Platform

**AirBooking** is a full-stack flight search, reservation, and operations platform built with **Django 5 / Django REST Framework** and **React 18 / Vite / Tailwind CSS**.

It is pre-configured to run locally on **Windows, macOS, and Linux** in just a few commands using **SQLite**, **eager Celery tasks**, and **console email output** — **no Redis, no SMTP server, and no external API keys required**.

---

## Features

- **Approval-Gated Authentication (JWT)**:
  - New registrations start as `Pending` and issue no tokens.
  - Admins approve or reject accounts; approval triggers an email (printed to the backend terminal in default mode) with a sign-in link.
  - Approval status is enforced on login, token refresh, and every API request (`ApprovedJWTAuthentication`).
- **Flight Search & Live Status**:
  - Search upcoming flights by origin/destination IATA code, any airport, date, minimum seats, availability, and price/departure sorting.
  - Live flight status (`/api/flights/{id}/live-status/`) chains **AirLabs -> OpenSky Network -> Deterministic Mock** with 60s caching and graceful fallback (never throws `5xx`).
- **Atomic Seat Booking & Checkout (INR ₹)**:
  - Prevents overbooking using conditional atomic SQL updates inside `transaction.atomic()`.
  - Computes `total_price` server-side in **Indian Rupees (INR / ₹)** and never logs or stores full card numbers or CVVs.
- **Printable E-Ticket with QR Code**:
  - Boarding pass view (`/booking/:id/ticket`) with an A4 `@media print` stylesheet and an SVG QR code (`qrcode.react`) encoding **only** the booking reference (`AB-XXXXXX`).
- **Admin Operations Console**:
  - Dashboard analytics (`GET /api/admin/stats/`) with revenue, booking status counts, occupancy %, and top routes.
  - Pending user approval queue, user search/filtering, flight CRUD, and inline flight status updates.

---

## Prerequisites

Install these on your system before starting:

- **Python** `3.11+` (verified on Python `3.12`)
- **Node.js** `18+` (includes `npm`)
- **Git** (optional, for cloning)

Check your versions:
```bash
python --version   # or python3 --version on macOS/Linux
node --version
npm --version
```

---

## Quick Start (Any System)

Clone or open the `airbooking` folder, then run **Backend** and **Frontend** in two separate terminals.

### 1. Backend Setup (Terminal 1)

#### macOS / Linux (`bash` / `zsh`)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py runserver
```

#### Windows (PowerShell)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py runserver
```
> **PowerShell tip:** If `Activate.ps1` is blocked by execution policy, either run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or skip activation and run `.\.venv\Scripts\python.exe` / `.\.venv\Scripts\pip.exe` directly.

#### Windows (Command Prompt / CMD)
```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate.bat
pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py seed_data
python manage.py runserver
```

Backend API will be live at **`http://127.0.0.1:8000`** (Swagger API docs at **`http://127.0.0.1:8000/api/docs/`**).

---

### 2. Frontend Setup (Terminal 2)

#### macOS / Linux
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

#### Windows (PowerShell / CMD)
```powershell
cd frontend
copy .env.example .env
npm install
npm run dev
```

Frontend will be live at **`http://localhost:5173`** (Vite automatically proxies `/api/*` requests to `http://127.0.0.1:8000`).

---

## Default Seeded Accounts & Test Cards

`python manage.py seed_data` is idempotent (safe to run multiple times; pass `--reset` to wipe and recreate sample data) and creates **36 flights** across the next 14 days in **INR (`₹`)**:

| Role | Email | Password | Notes |
|---|---|---|---|
| **Admin** | `admin@airbooking.com` | `Admin@12345` | Approved staff/admin (`is_staff=True`) |
| **Demo Traveler** | `demo@airbooking.com` | `Demo@12345` | Approved user with 3 sample bookings |
| **Pending Travelers (x2)** | `priya.nair@example.com`, `rahul.menon@example.com` | `Pending@12345` | Ready to review in Admin pending queue |

### Payment Checkout Test Cards
- **Success (`201 Created`)**: Any valid 13–19 digit card number **not** ending in `0000` (e.g., `4111 1111 1111 4242`), any future expiry (`MM/YY`), and 3–4 digit CVV.
- **Decline (`402 Payment Required`)**: Any valid card number **ending in `0000`** (e.g., `4111 1111 1111 0000`). Seats are atomically rolled back and a `Failed` audit record is saved.

---

## Application Routes

### Frontend Routes (`http://localhost:5173`)

| Route | Access | Description |
|---|---|---|
| `/login`, `/register` | Guest | Sign in & traveler registration (`Pending` approval flow) |
| `/dashboard` | Approved User | Quick flight search & upcoming trips overview |
| `/flights` | Approved User | Search flights with filters, sorting & pagination |
| `/flights/:id` | Approved User | Flight details, live status, seat stepper & checkout |
| `/booking/confirmation/:id` | Approved User | Confirmation summary & **View ticket** button |
| `/booking/:id/ticket` | Owner | Printable A4 boarding pass with SVG QR code (booking ref only) |
| `/my-trips` | Approved User | Upcoming/Past trips with 60s status polling & **View ticket** links |
| `/admin`, `/admin/users`, `/admin/flights` | Admin | Stats dashboard, user approvals, and flight CRUD/status management |

### Backend API Endpoints (`http://127.0.0.1:8000`)

Interactive documentation is available at **`/api/docs/`** (OpenAPI schema at `/api/schema/`).

| Method | Endpoint | Access |
|---|---|---|
| `POST` | `/api/auth/register/` | Public |
| `POST` | `/api/auth/login/` | Public |
| `POST` | `/api/auth/token/refresh/` | Valid refresh token |
| `GET` | `/api/auth/me/` | Approved User |
| `GET` | `/api/flights/search/` | Approved User |
| `GET` | `/api/flights/{id}/` | Approved User |
| `GET` | `/api/flights/{id}/live-status/` | Approved User |
| `GET`, `POST` | `/api/bookings/` | Approved User |
| `GET` | `/api/bookings/{id}/` | Owner (`404` for others) |
| `GET` | `/api/admin/users/`, `/api/admin/users/pending/` | Admin |
| `POST` | `/api/admin/users/{id}/approve/`, `/api/admin/users/{id}/reject/` | Admin |
| `GET`, `POST` | `/api/admin/flights/` | Admin |
| `GET`, `PUT`, `PATCH`, `DELETE` | `/api/admin/flights/{id}/` | Admin |
| `PUT` | `/api/admin/flights/{id}/status/` | Admin |
| `GET` | `/api/admin/stats/` | Admin |

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default (`.env.example`) | Purpose |
|---|---|---|
| `SECRET_KEY` | local dev placeholder | Django secret key (change in production) |
| `DEBUG` | `False` | Debug mode (`False` recommended) |
| `ALLOWED_HOSTS` | `localhost,127.0.0.1` | Allowed hostnames |
| `DATABASE_URL` | `sqlite:///db.sqlite3` | Database URL (supports PostgreSQL) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Allowed frontend origins |
| `FRONTEND_URL` | `http://localhost:5173` | Used for login link inside approval emails |
| `ACCESS_TOKEN_LIFETIME_MINUTES` | `20` | JWT access token lifetime |
| `REFRESH_TOKEN_LIFETIME_DAYS` | `7` | JWT refresh token lifetime |
| `CELERY_TASK_ALWAYS_EAGER` | `True` | `True` runs tasks inline without Redis |
| `CELERY_BROKER_URL` | `redis://localhost:6379/0` | Broker URL when eager mode is `False` |
| `EMAIL_BACKEND` | `django.core.mail.backends.console.EmailBackend` | Prints emails to terminal; switch to `smtp.EmailBackend` for SMTP |
| `AIRLABS_API_KEY` | empty | Optional API key for live flight telemetry |

### Frontend (`frontend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | empty | Leave blank in dev to use Vite's `/api` proxy; set to backend URL in production |

---

## Optional Production Configurations

### Switch from SQLite to PostgreSQL
1. Uncomment `psycopg[binary]` in `backend/requirements.txt` and run `pip install -r requirements.txt`.
2. Update `DATABASE_URL` in `backend/.env`:
   ```env
   DATABASE_URL=postgres://user:password@localhost:5432/airbooking
   ```
3. Run `python manage.py migrate && python manage.py seed_data`.

### Run Real Celery Worker + Redis + SMTP
1. In `backend/.env`, set `CELERY_TASK_ALWAYS_EAGER=False`, `CELERY_BROKER_URL=redis://localhost:6379/0`, and configure `EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend` with your SMTP credentials.
2. Start Redis, then launch the Celery worker inside `backend/`:
   ```bash
   celery -A config worker -l info
   ```

---

## Running Tests & Builds

### Backend
```bash
cd backend
python manage.py check
python manage.py test apps
```

### Frontend
```bash
cd frontend
npm run lint
npm run build
```

---

## Project Structure

```
airbooking/
├── README.md
├── .gitignore
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── .env.example
│   ├── config/            # settings.py, urls.py, celery.py, wsgi.py, asgi.py
│   ├── templates/emails/  # approval & rejection email templates
│   └── apps/
│       ├── core/          # permissions, exception handler, pagination, stats, seed_data
│       ├── users/         # custom User model, JWT auth/refresh, Celery email tasks
│       ├── flights/       # Flight model, search filters, live_status service
│       └── bookings/      # Booking model, atomic booking service, payment processor
└── frontend/
    ├── package.json
    ├── .env.example
    ├── vite.config.js
    ├── tailwind.config.js
    └── src/
        ├── api/           # Axios client (single-flight refresh) & endpoint wrappers
        ├── context/       # AuthContext & AuthProvider
        ├── hooks/         # useAuth, useFlights, useBookings
        ├── components/    # Navbar, FlightCard, SeatStepper, PaymentModal, BoardingPass, etc.
        ├── pages/         # Auth, Dashboard, Flights, Confirmation, TicketPage, MyTrips, Admin
        ├── routes/        # ProtectedRoute, AdminRoute, GuestRoute
        └── utils/         # INR currency/date formatters & DRF error parser
```

---

## Troubleshooting

- **Moved the folder to another path and `.venv` fails on Windows**: Recreate the virtual environment inside `backend/`:
  ```powershell
  rmdir /s /q .venv
  python -m venv .venv
  .\.venv\Scripts\Activate.ps1
  pip install -r requirements.txt
  ```
- **`502` / `ECONNREFUSED` in the frontend**: Ensure the Django backend is running on port `8000` (`python manage.py runserver`) before using `http://localhost:5173`.
- **Port `8000` or `5173` already in use**: Pass another port, e.g. `python manage.py runserver 8001` (and update `vite.config.js` proxy target or `VITE_API_BASE_URL`), or `npm run dev -- --port 5174`.
- **`403` `account_pending` on login**: New accounts require admin approval. Sign in as `admin@airbooking.com` (`Admin@12345`) to approve them, or use `demo@airbooking.com` (`Demo@12345`).
