# 💎 Al Huda Real Estate — Sheikh Zayed Luxury Property Portal

Bilingual (**Arabic / English**) luxury real estate platform and executive admin dashboard tailored for **Sheikh Zayed City, Egypt**, built on a high-concurrency Node.js + Express architecture with **EGP (ج.م)** pricing.

---

## ✨ Key Features

### 🌐 Client Portal (`/`)
- **Bilingual AR / EN Engine (`public/js/i18n.js`)**: Instant RTL / LTR switching with complete Arabic & English synchronization and unified **Egyptian Pound (`ج.م` / `EGP`)** formatting.
- **Mobile-First Luxury UI**: Glassmorphic dark obsidian & brushed-gold design optimized for mobile (`<= 360px`, `<= 480px`, `<= 767px`), tablets, and desktop viewports with non-colliding card overlays.
- **Compound Quick Filter Pills & Search Hub**: Instant filtering across premier Sheikh Zayed compounds (*Allegria Golf, Beverly Hills, Zed Towers, Westown Sodic, Palm Hills, Karma, Belle Vie, Royal City, District 11*), property types, bedrooms (including 2+ bedrooms), amenities, and EGP price ranges.
- **Interactive Tools**:
  - Property Comparison Engine (side-by-side up to 4 properties with best-value highlights).
  - Wishlist Slide-Out Drawer with total portfolio valuation.
  - Mortgage & Installment Calculator in EGP.
  - Exportable Property PDF Brochures (`html2pdf.js`).
  - Direct WhatsApp & Private Viewing Booking Modals.

### 🔒 Admin Dashboard (`/admin.html`)
- **Executive Analytics**: Live KPIs for total properties, portfolio value in EGP, viewing bookings, and client inquiries.
- **Instant Property Management (CRUD)**: Live search, compound dropdown, status tabs, featured toggle star, quick review modal, and compound/badge preset chips.
- **Visual Media Manager & Local Uploads**: Drag-and-drop image & video uploads (`multer`), cover image selection, and external media URL support.
- **Backup & Restore**: JSON export, restore from backup, and reset to seed data.

### ⚡ High-Performance Server (`server.js`)
- **In-Memory Zero-Lock Cache** with crash-safe atomic asynchronous disk persistence.
- **Native Zlib Compression** (`Brotli`, `Gzip`, `Deflate`) + HTTP `ETag` / `304 Not Modified`.
- **Token Bucket Rate Limiter** & security headers (`X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`).
- **Multi-Core Clustering Support** (`CLUSTER=true`).

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** v18+ (tested on Node v24)

### Installation & Running
```bash
# Install dependencies
npm install

# Run production server
npm start

# Run development server (auto-watch)
npm run dev
```

Once running:
- **Public Website:** `http://localhost:3000`
- **Admin Dashboard:** `http://localhost:3000/admin.html`
- **Health Check:** `http://localhost:3000/api/health`

---

## 🧪 Running Verification Tests

With the server running on port `3000`:
```bash
node test_api.js
```
Verifies all **15** automated checks covering security headers, filters, bilingual i18n sync, admin UI controls, EGP database integrity, ETag caching, and concurrent throughput.

---

## 📁 Project Structure

```text
Al-Huda-Real-Estate/
├── data/
│   ├── database.json       # Active listings, viewings, and inquiries database
│   └── seed_backup.json    # Default Sheikh Zayed seed backup
├── public/
│   ├── css/                # style.css & admin.css
│   ├── js/                 # app.js, admin.js & i18n.js
│   ├── uploads/            # Uploaded property photos & videos
│   ├── admin.html          # Executive Admin Dashboard
│   ├── index.html          # Main Luxury Showcase Portal
│   └── favicon.svg
├── index.html              # Root redirect to public/index.html
├── package.json
├── server.js               # Express high-concurrency server & REST API
└── test_api.js             # 15-point automated verification suite
```
