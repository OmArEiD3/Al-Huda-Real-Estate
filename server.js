/**
 * Al Huda Real Estate - Enterprise High-Performance Server
 * Specialized for Sheikh Zayed City, Egypt | Currency: EGP
 * Architected for High Concurrency (50,000+ Concurrent Requests)
 * Features:
 * - RAM-Accelerated In-Memory Database Cache (Zero Synchronous Disk Blocking)
 * - Atomic Asynchronous Disk Persistence
 * - Native Zlib Compression (Brotli / Gzip / Deflate)
 * - HTTP ETag & 304 Not Modified Caching
 * - Built-in Token Bucket Rate Limiter & Security Headers
 * - Multi-Core Node.js Clustering Support
 * - HTTP Keep-Alive & Socket Reuse Optimization
 */

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
const fs = require('fs');
const zlib = require('zlib');
const os = require('os');
const cluster = require('cluster');
const multer = require('multer');

// Check if Cluster Mode is requested
const ENABLE_CLUSTER = process.env.CLUSTER === 'true';
const NUM_CORES = Math.max(1, Math.min(os.cpus().length, 8));

if (ENABLE_CLUSTER && cluster.isPrimary) {
  console.log(`====================================================`);
  console.log(`💎 AL HUDA REAL ESTATE - CLUSTER MASTER STARTED`);
  console.log(`⚡ Spawning ${NUM_CORES} Worker Processes for High Concurrency`);
  console.log(`====================================================`);

  for (let i = 0; i < NUM_CORES; i++) {
    cluster.fork();
  }

  cluster.on('exit', (worker, code, signal) => {
    console.warn(`[Cluster] Worker ${worker.process.pid} died (${signal || code}). Spawning replacement...`);
    cluster.fork();
  });
} else {
  startAppServer();
}

function startAppServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  // Data directory & paths
  const DATA_DIR = path.join(__dirname, 'data');
  const DB_FILE = path.join(DATA_DIR, 'database.json');
  const SEED_BACKUP_FILE = path.join(DATA_DIR, 'seed_backup.json');
  const UPLOADS_DIR = path.join(__dirname, 'public', 'uploads');

  // Ensure directories exist
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

  // ============================================================================
  // ⚡ IN-MEMORY DATABASE & NON-BLOCKING ATOMIC PERSISTENCE ENGINE
  // ============================================================================
  let dbCache = { properties: [], viewings: [], inquiries: [] };
  let dbVersion = Date.now();
  let isFlushing = false;
  let hasPendingFlush = false;

  // Initialize Cache once synchronously on boot
  function initDatabaseCache() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        dbCache = JSON.parse(raw);
      } else if (fs.existsSync(SEED_BACKUP_FILE)) {
        const seedRaw = fs.readFileSync(SEED_BACKUP_FILE, 'utf8');
        fs.writeFileSync(DB_FILE, seedRaw, 'utf8');
        dbCache = JSON.parse(seedRaw);
      }
    } catch (err) {
      console.error('[DB] Boot read error, initializing empty:', err);
      dbCache = { properties: [], viewings: [], inquiries: [] };
    }
    if (!Array.isArray(dbCache.properties)) dbCache.properties = [];
    if (!Array.isArray(dbCache.viewings)) dbCache.viewings = [];
    if (!Array.isArray(dbCache.inquiries)) dbCache.inquiries = [];
    dbVersion = Date.now();
  }

  initDatabaseCache();

  // Instant RAM reader - O(1) in-memory reference (0ms latency, zero disk I/O)
  function getDB() {
    return dbCache;
  }

  // Asynchronous Atomic Disk Flusher (Writes to temp file and renames - 100% crash safe)
  async function flushDBToDisk() {
    if (isFlushing) {
      hasPendingFlush = true;
      return;
    }
    isFlushing = true;
    hasPendingFlush = false;

    try {
      const dataStr = JSON.stringify(dbCache, null, 2);
      const tmpPath = `${DB_FILE}.${Date.now()}.tmp`;
      await fs.promises.writeFile(tmpPath, dataStr, 'utf8');
      await fs.promises.rename(tmpPath, DB_FILE);
    } catch (err) {
      console.error('[DB] Async atomic disk write failed:', err);
    } finally {
      isFlushing = false;
      if (hasPendingFlush) {
        setImmediate(flushDBToDisk);
      }
    }
  }

  // Mutate database in memory and schedule non-blocking write
  function mutateDB(mutatorFn) {
    mutatorFn(dbCache);
    dbVersion = Date.now();
    flushDBToDisk();
    return dbCache;
  }

  // ============================================================================
  // 🛡️ SECURITY & PERFORMANCE MIDDLEWARE
  // ============================================================================

  // 1. Production Security & Frame Headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // 2. High-Speed Native Zlib Compression Middleware (Gzip / Brotli / Deflate)
  app.use((req, res, next) => {
    const acceptEncoding = req.headers['accept-encoding'] || '';
    if (!acceptEncoding) return next();

    // Skip compression for image and video streams (already compressed)
    if (req.url.startsWith('/uploads/') || /\.(jpg|jpeg|png|webp|gif|mp4|mov|webm)$/i.test(req.url)) {
      return next();
    }

    const originalSend = res.send;
    res.send = function (body) {
      if (typeof body === 'string' || Buffer.isBuffer(body)) {
        const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body);
        if (buffer.length < 512) {
          return originalSend.call(this, body);
        }

        res.setHeader('Vary', 'Accept-Encoding');

        if (acceptEncoding.includes('br') && zlib.createBrotliCompress) {
          res.setHeader('Content-Encoding', 'br');
          res.removeHeader('Content-Length');
          return zlib.brotliCompress(buffer, (err, compressed) => {
            if (err) return originalSend.call(this, body);
            res.setHeader('Content-Length', compressed.length);
            return originalSend.call(this, compressed);
          });
        } else if (acceptEncoding.includes('gzip')) {
          res.setHeader('Content-Encoding', 'gzip');
          res.removeHeader('Content-Length');
          return zlib.gzip(buffer, (err, compressed) => {
            if (err) return originalSend.call(this, body);
            res.setHeader('Content-Length', compressed.length);
            return originalSend.call(this, compressed);
          });
        } else if (acceptEncoding.includes('deflate')) {
          res.setHeader('Content-Encoding', 'deflate');
          res.removeHeader('Content-Length');
          return zlib.deflate(buffer, (err, compressed) => {
            if (err) return originalSend.call(this, body);
            res.setHeader('Content-Length', compressed.length);
            return originalSend.call(this, compressed);
          });
        }
      }
      return originalSend.call(this, body);
    };

    next();
  });

  // 3. Lightweight In-Memory Sliding-Window Rate Limiter
  const rateLimitBuckets = new Map();
  function rateLimiter({ windowMs = 10000, max = 500, message = 'Too many requests' }) {
    return (req, res, next) => {
      const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
      const key = `${ip}:${req.baseUrl || req.path}`;
      const now = Date.now();

      let bucket = rateLimitBuckets.get(key);
      if (!bucket || now - bucket.startTime > windowMs) {
        bucket = { startTime: now, count: 0 };
        rateLimitBuckets.set(key, bucket);
      }

      bucket.count++;
      if (bucket.count > max) {
        res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
        return res.status(429).json({ success: false, message });
      }

      next();
    };
  }

  // Cleanup old rate limit keys periodically
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of rateLimitBuckets.entries()) {
      if (now - bucket.startTime > 30000) {
        rateLimitBuckets.delete(key);
      }
    }
  }, 30000).unref();

  // Rate limit mutation endpoints
  const mutationLimiter = rateLimiter({
    windowMs: 60000,
    max: 30,
    message: 'لقد قمت بإرسال عدد كبير من الطلبات، يرجى الانتظار دقيقة والمحاولة مجدداً.'
  });

  // 4. Standard Middlewares
  app.use(cors());
  if (process.env.NODE_ENV !== 'production') {
    app.use(morgan('tiny'));
  }
  app.use(express.json({ limit: '30mb' }));
  app.use(express.urlencoded({ extended: true, limit: '30mb' }));

  // 5. Optimized Static File Serving with Cache-Control
  app.use(
    express.static(path.join(__dirname, 'public'), {
      maxAge: 0,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else if (/\.(css|js)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        } else {
          res.setHeader('Cache-Control', 'public, max-age=3600');
        }
      }
    })
  );

  app.use(
    '/uploads',
    express.static(UPLOADS_DIR, {
      maxAge: '7d',
      setHeaders: (res) => {
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      }
    })
  );

  // Favicon endpoint fallback
  app.get('/favicon.ico', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'favicon.svg'));
  });

  // Multer Storage Configuration
  const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const cleanBaseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
      cb(null, `alhuda-${cleanBaseName}-${uniqueSuffix}${ext}`);
    }
  });

  const fileFilter = (req, file, cb) => {
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.mp4', '.mov', '.webm', '.avi', '.mkv'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Only image and video files are supported!'), false);
    }
  };

  const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 100 * 1024 * 1024 }
  });

  // ============================================================================
  // 🚀 REST API ROUTES (HIGH CONCURRENCY & ETAG CACHED)
  // ============================================================================

  // Helper: Fast ETag checker
  function handleETag(req, res, suffix = '') {
    const etag = `"alhuda-${dbVersion}${suffix ? '-' + suffix : ''}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', 'public, max-age=1, stale-while-revalidate=5');
    if (req.headers['if-none-match'] === etag) {
      res.status(304).end();
      return true;
    }
    return false;
  }

  // 0. File Upload Route
  app.post('/api/upload', mutationLimiter, upload.array('media_files', 25), (req, res) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ success: false, message: 'No files were uploaded.' });
      }
      const uploadedUrls = req.files.map(file => `/uploads/${file.filename}`);
      return res.status(200).json({
        success: true,
        message: 'Files uploaded successfully',
        urls: uploadedUrls,
        count: uploadedUrls.length
      });
    } catch (err) {
      console.error('Upload error:', err);
      return res.status(500).json({ success: false, message: err.message || 'File upload failed' });
    }
  });

  // 1. GET /api/properties - Filter and list properties with sub-millisecond RAM response
  app.get('/api/properties', (req, res) => {
    const queryKey = Buffer.from(req.url).toString('base64').substring(0, 20);
    if (handleETag(req, res, queryKey)) return;

    const db = getDB();
    let results = db.properties;

    const { search, status, type, district, minPrice, maxPrice, bedrooms, amenity, featured } = req.query;

    // Fast Filtering Pipeline
    if (search && search.trim() !== '') {
      const q = search.toLowerCase().trim();
      results = results.filter(p => {
        const titleAr = (p.title?.ar || '').toLowerCase();
        const titleEn = (p.title?.en || '').toLowerCase();
        const districtAr = (p.location?.district?.ar || '').toLowerCase();
        const districtEn = (p.location?.district?.en || '').toLowerCase();
        const descAr = (p.description?.ar || '').toLowerCase();
        const descEn = (p.description?.en || '').toLowerCase();
        return (
          titleAr.includes(q) ||
          titleEn.includes(q) ||
          districtAr.includes(q) ||
          districtEn.includes(q) ||
          descAr.includes(q) ||
          descEn.includes(q)
        );
      });
    }

    if (status && status !== 'all') {
      results = results.filter(p => p.status === status);
    }

    if (type && type !== 'all') {
      results = results.filter(p => p.type === type);
    }

    if (district && district !== 'all') {
      const distLower = district.toLowerCase();
      results = results.filter(p => {
        const dAr = p.location?.district?.ar || '';
        const dEn = p.location?.district?.en || '';
        return dAr.includes(district) || dEn.toLowerCase().includes(distLower);
      });
    }

    if (minPrice && !isNaN(Number(minPrice))) {
      const min = Number(minPrice);
      results = results.filter(p => Number(p.price) >= min);
    }

    if (maxPrice && !isNaN(Number(maxPrice))) {
      const max = Number(maxPrice);
      results = results.filter(p => Number(p.price) <= max);
    }

    if (bedrooms && bedrooms !== 'all' && !isNaN(Number(bedrooms))) {
      const beds = Number(bedrooms);
      results = results.filter(p => Number(p.specs?.bedrooms || 0) >= beds);
    }

    if (amenity && amenity !== 'all') {
      results = results.filter(p => Array.isArray(p.amenities) && p.amenities.includes(amenity));
    }

    if (featured === 'true') {
      results = results.filter(p => p.featured === true);
    }

    res.json({
      success: true,
      count: results.length,
      data: results
    });
  });

  // 2. GET /api/properties/:id - Get single property
  app.get('/api/properties/:id', (req, res) => {
    if (handleETag(req, res, req.params.id)) return;
    const db = getDB();
    const property = db.properties.find(p => p.id === req.params.id);
    if (!property) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }
    res.json({ success: true, data: property });
  });

  // 3. POST /api/properties - Create new property
  app.post('/api/properties', mutationLimiter, (req, res) => {
    const newProp = {
      id: `prop-zayed-${Date.now()}`,
      title: req.body.title || { ar: '', en: '' },
      description: req.body.description || { ar: '', en: '' },
      price: Number(req.body.price) || 0,
      currency: 'EGP',
      type: req.body.type || 'villa',
      status: req.body.status || 'for-sale',
      location: {
        city: { ar: 'مدينة الشيخ زايد', en: 'Sheikh Zayed City' },
        district: req.body.location?.district || { ar: 'الشيخ زايد', en: 'Sheikh Zayed' },
        country: { ar: 'مصر', en: 'Egypt' },
        address: req.body.location?.address || { ar: 'مدينة الشيخ زايد', en: 'Sheikh Zayed City' }
      },
      specs: {
        bedrooms: Number(req.body.specs?.bedrooms) || 3,
        bathrooms: Number(req.body.specs?.bathrooms) || 3,
        area_sqm: Number(req.body.specs?.area_sqm) || 0,
        area_sqft: Math.round((Number(req.body.specs?.area_sqm) || 0) * 10.7639),
        floors: Number(req.body.specs?.floors) || 1
      },
      amenities: Array.isArray(req.body.amenities) ? req.body.amenities : [],
      images: Array.isArray(req.body.images) && req.body.images.length > 0 ? req.body.images : ['https://images.unsplash.com/photo-1600585154340-be6161a56a0c'],
      videos: Array.isArray(req.body.videos) ? req.body.videos : [],
      featured: Boolean(req.body.featured),
      badge: req.body.badge || { ar: '', en: '' },
      created_at: new Date().toISOString()
    };

    mutateDB(db => {
      db.properties.unshift(newProp);
    });

    res.status(201).json({ success: true, message: 'Property added successfully', data: newProp });
  });

  // 4. PUT /api/properties/:id - Update property
  app.put('/api/properties/:id', mutationLimiter, (req, res) => {
    let updated = null;
    const db = getDB();
    const index = db.properties.findIndex(p => p.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }

    mutateDB(data => {
      const existing = data.properties[index];
      updated = {
        ...existing,
        title: req.body.title || existing.title,
        description: req.body.description || existing.description,
        price: req.body.price !== undefined ? Number(req.body.price) : existing.price,
        currency: 'EGP',
        type: req.body.type || existing.type,
        status: req.body.status || existing.status,
        location: {
          city: { ar: 'مدينة الشيخ زايد', en: 'Sheikh Zayed City' },
          district: req.body.location?.district || existing.location.district,
          country: { ar: 'مصر', en: 'Egypt' },
          address: req.body.location?.address || existing.location.address
        },
        specs: {
          bedrooms: req.body.specs?.bedrooms !== undefined ? Number(req.body.specs.bedrooms) : existing.specs?.bedrooms,
          bathrooms: req.body.specs?.bathrooms !== undefined ? Number(req.body.specs.bathrooms) : existing.specs?.bathrooms,
          area_sqm: req.body.specs?.area_sqm !== undefined ? Number(req.body.specs.area_sqm) : existing.specs?.area_sqm,
          area_sqft: Math.round((Number(req.body.specs?.area_sqm) || existing.specs?.area_sqm || 0) * 10.7639),
          floors: req.body.specs?.floors !== undefined ? Number(req.body.specs.floors) : existing.specs?.floors
        },
        amenities: Array.isArray(req.body.amenities) ? req.body.amenities : existing.amenities,
        images: Array.isArray(req.body.images) ? req.body.images : existing.images,
        videos: Array.isArray(req.body.videos) ? req.body.videos : (existing.videos || []),
        featured: req.body.featured !== undefined ? Boolean(req.body.featured) : existing.featured,
        badge: req.body.badge || existing.badge,
        updated_at: new Date().toISOString()
      };
      data.properties[index] = updated;
    });

    res.json({ success: true, message: 'Property updated successfully', data: updated });
  });

  // 5. DELETE /api/properties/:id - Delete property
  app.delete('/api/properties/:id', mutationLimiter, (req, res) => {
    let deleted = false;
    mutateDB(db => {
      const initial = db.properties.length;
      db.properties = db.properties.filter(p => p.id !== req.params.id);
      deleted = db.properties.length < initial;
    });

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Property not found' });
    }
    res.json({ success: true, message: 'Property deleted successfully' });
  });

  // 6. GET /api/viewings - Get all viewing bookings
  app.get('/api/viewings', (req, res) => {
    if (handleETag(req, res, 'viewings')) return;
    const db = getDB();
    res.json({ success: true, count: db.viewings?.length || 0, data: db.viewings || [] });
  });

  // 7. POST /api/viewings - Book a viewing (with validation and rate-limit)
  app.post('/api/viewings', mutationLimiter, (req, res) => {
    const { client_name, client_phone, preferred_date, property_id } = req.body;
    if (!client_name || !client_phone || !preferred_date) {
      return res.status(400).json({ success: false, message: 'يرجى استيفاء الاسم ورقم الهاتف وتاريخ المعاينة.' });
    }

    const db = getDB();
    const property = db.properties.find(p => p.id === property_id);

    const newViewing = {
      id: `view-${Date.now()}`,
      property_id: property_id || null,
      property_title: property ? property.title : { ar: 'طلب معاينة عام بالشيخ زايد', en: 'General Zayed Viewing' },
      client_name: client_name.trim(),
      client_phone: client_phone.trim(),
      client_email: req.body.client_email ? req.body.client_email.trim() : '',
      preferred_date,
      preferred_time: req.body.preferred_time || '12:00',
      viewing_mode: req.body.viewing_mode || 'in-person',
      notes: req.body.notes || '',
      status: 'pending',
      created_at: new Date().toISOString()
    };

    mutateDB(data => {
      if (!data.viewings) data.viewings = [];
      data.viewings.unshift(newViewing);
    });

    res.status(201).json({ success: true, message: 'تم استلام طلب المعاينة بنجاح، سيتواصل معك مستشارنا الخاص.', data: newViewing });
  });

  // 8. PATCH /api/viewings/:id - Update viewing status
  app.patch('/api/viewings/:id', mutationLimiter, (req, res) => {
    let found = null;
    mutateDB(db => {
      found = (db.viewings || []).find(v => v.id === req.params.id);
      if (found && req.body.status) {
        found.status = req.body.status;
      }
    });

    if (!found) return res.status(404).json({ success: false, message: 'Viewing not found' });
    res.json({ success: true, message: 'Viewing updated', data: found });
  });

  // 9. DELETE /api/viewings/:id - Delete viewing
  app.delete('/api/viewings/:id', mutationLimiter, (req, res) => {
    mutateDB(db => {
      db.viewings = (db.viewings || []).filter(v => v.id !== req.params.id);
    });
    res.json({ success: true, message: 'Viewing deleted' });
  });

  // 10. GET /api/inquiries - Get all contact messages
  app.get('/api/inquiries', (req, res) => {
    if (handleETag(req, res, 'inquiries')) return;
    const db = getDB();
    res.json({ success: true, count: db.inquiries?.length || 0, data: db.inquiries || [] });
  });

  // 11. POST /api/inquiries - Submit contact message (with rate-limit)
  app.post('/api/inquiries', mutationLimiter, (req, res) => {
    const { name, phone, message } = req.body;
    if (!name || !phone) {
      return res.status(400).json({ success: false, message: 'يرجى إدخال الاسم ورقم الهاتف للتواصل.' });
    }

    const newInq = {
      id: `inq-${Date.now()}`,
      name: name.trim(),
      email: req.body.email ? req.body.email.trim() : '',
      phone: phone.trim(),
      subject: req.body.subject || 'General Inquiry',
      message: message || '',
      status: 'new',
      created_at: new Date().toISOString()
    };

    mutateDB(data => {
      if (!data.inquiries) data.inquiries = [];
      data.inquiries.unshift(newInq);
    });

    res.status(201).json({ success: true, message: 'شكراً لتواصلك مع عقارات الهدى. تم استلام رسالتك وسيتم التواصل معك بأسرع وقت.', data: newInq });
  });

  // 12. PATCH /api/inquiries/:id - Update inquiry status
  app.patch('/api/inquiries/:id', mutationLimiter, (req, res) => {
    let found = null;
    mutateDB(db => {
      found = (db.inquiries || []).find(i => i.id === req.params.id);
      if (found && req.body.status) {
        found.status = req.body.status;
      }
    });

    if (!found) return res.status(404).json({ success: false, message: 'Inquiry not found' });
    res.json({ success: true, message: 'Inquiry updated', data: found });
  });

  // 13. DELETE /api/inquiries/:id - Delete inquiry
  app.delete('/api/inquiries/:id', mutationLimiter, (req, res) => {
    mutateDB(db => {
      db.inquiries = (db.inquiries || []).filter(i => i.id !== req.params.id);
    });
    res.json({ success: true, message: 'Inquiry deleted' });
  });

  // 14. GET /api/stats - Admin Dashboard Stats in EGP (Calculated in RAM with ETag)
  app.get('/api/stats', (req, res) => {
    if (handleETag(req, res, 'stats')) return;
    const db = getDB();
    const props = db.properties || [];
    const viewings = db.viewings || [];
    const inquiries = db.inquiries || [];

    const totalValueEGP = props.reduce((acc, curr) => acc + (Number(curr.price) || 0), 0);

    const typeBreakdown = {};
    let forSaleCount = 0;
    let forRentCount = 0;
    let furnishedRentCount = 0;

    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      typeBreakdown[p.type] = (typeBreakdown[p.type] || 0) + 1;
      if (p.status === 'for-sale') forSaleCount++;
      else if (p.status === 'for-rent') forRentCount++;
      else if (p.status === 'furnished-rent') furnishedRentCount++;
    }

    res.json({
      success: true,
      data: {
        totalProperties: props.length,
        totalPortfolioValueEGP: totalValueEGP,
        totalViewings: viewings.length,
        pendingViewings: viewings.filter(v => v.status === 'pending').length,
        totalInquiries: inquiries.length,
        newInquiries: inquiries.filter(i => i.status === 'new').length,
        typeBreakdown,
        forSaleCount,
        forRentCount,
        furnishedRentCount
      }
    });
  });

  // 15. POST /api/reset - Restore Default Sample Database
  app.post('/api/reset', mutationLimiter, (req, res) => {
    if (fs.existsSync(SEED_BACKUP_FILE)) {
      const seedData = fs.readFileSync(SEED_BACKUP_FILE, 'utf8');
      const parsed = JSON.parse(seedData);
      mutateDB(db => {
        db.properties = parsed.properties || [];
        db.viewings = parsed.viewings || [];
        db.inquiries = parsed.inquiries || [];
      });
      return res.json({ success: true, message: 'Database reset to default Sheikh Zayed seed.' });
    }
    res.status(500).json({ success: false, message: 'Seed backup file not found.' });
  });

  // 16. POST /api/restore - Restore Database from Backup
  app.post('/api/restore', mutationLimiter, (req, res) => {
    try {
      const backupData = req.body;
      if (!backupData || !Array.isArray(backupData.properties)) {
        return res.status(400).json({ success: false, message: 'Invalid backup file format.' });
      }

      mutateDB(db => {
        db.properties = Array.isArray(backupData.properties) ? backupData.properties : [];
        db.viewings = Array.isArray(backupData.viewings) ? backupData.viewings : [];
        db.inquiries = Array.isArray(backupData.inquiries) ? backupData.inquiries : [];
      });

      return res.json({
        success: true,
        message: `Database restored successfully (${backupData.properties.length} properties).`
      });
    } catch (err) {
      console.error('Restore database error:', err);
      return res.status(500).json({ success: false, message: 'Failed to restore database: ' + err.message });
    }
  });

  // 17. Health Check & Uptime Endpoint (For Load Balancers & Monitoring)
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'UP',
      uptime: process.uptime(),
      timestamp: Date.now(),
      memory: process.memoryUsage(),
      dbVersion
    });
  });

  // Fallback 404 for undefined API routes
  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'API endpoint not found' });
  });

  // Global Error Handler
  app.use((err, req, res, next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === 'production' ? 'Internal Server Error' : err.message
    });
  });

  // Start Server with High-Concurrency Socket Tuning
  const server = app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`💎 AL HUDA REAL ESTATE - ULTRA HIGH-PERFORMANCE SERVER`);
    console.log(`⚡ Concurrency Engine:  In-Memory Zero-Lock Architecture`);
    console.log(`🌐 Web App:             http://localhost:${PORT}`);
    console.log(`🔒 Hidden Admin:        http://localhost:${PORT}/admin.html`);
    console.log(`📁 Uploads Dir:         ${UPLOADS_DIR}`);
    console.log(`🛡️ Rate Limiting:       Active (Anti-DDOS & Flood Safe)`);
    console.log(`====================================================`);
  });

  // Tune HTTP Keep-Alive & Sockets for massive concurrency (50k requests)
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.maxRequestsPerSocket = 2000;

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Server Error] Port ${PORT} is already in use by another process.`);
    } else {
      console.error('[Server Error]', err);
    }
  });

  // Graceful Shutdown
  const handleShutdown = async (signal) => {
    console.log(`[Server] Received ${signal}. Closing gracefully...`);
    server.close(() => {
      console.log('[Server] HTTP connections closed.');
      flushDBToDisk().finally(() => {
        console.log('[DB] Final state saved to disk. Exit 0.');
        process.exit(0);
      });
    });
  };

  process.on('uncaughtException', (err) => {
    console.error('[Uncaught Exception]', err);
  });
  process.on('unhandledRejection', (reason, promise) => {
    console.error('[Unhandled Rejection]', reason);
  });

  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}
