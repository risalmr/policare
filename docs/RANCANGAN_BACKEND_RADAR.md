# Rancangan Backend — Voice & Feedback Radar

## 1. Ringkasan

Komponen `src/components/RadarScreen.jsx` membutuhkan backend untuk empat fungsi utama:

1. **Suara Pasien / VOC**: daftar, filter, detail, pencatatan manual, impor spreadsheet, balasan, dan eskalasi.
2. **Suara Staf / VOE**: daftar, pencatatan internal, anonimitas, upvote sejawat, dan tindak lanjut manajemen.
3. **Korelasi 360°**: menghubungkan keluhan pasien dengan kendala operasional staf berdasarkan kategori/unit.
4. **Analitik**: KPI kritik, urgensi staf, korelasi, sentimen, dan indeks kepuasan.

Frontend saat ini masih menyimpan sebagian data di state React dengan data awal hardcoded. Pola ini hanya cocok sebagai prototype dan belum aman digunakan sebagai sistem operasional rumah sakit.

## 2. Temuan dari Komponen

### Data yang ditangani

**VOC pasien**:
- identitas dan nomor RM;
- nomor telepon;
- kanal sumber;
- petugas pencatat;
- kategori, unit/departemen;
- sentimen, rating bintang, status, isi keluhan;
- draf balasan, balasan yang dikirim, waktu, dan status penyelesaian.

**VOE staf**:
- identitas atau anonim;
- peran, unit, shift;
- kategori dan urgensi;
- judul serta uraian;
- jumlah upvote, status, dan respons manajemen.

**Aksi**:
- membuat feedback manual;
- mengimpor spreadsheet;
- mengirim balasan ke pasien;
- eskalasi ke departemen;
- membuat/merujuk isu krisis;
- memberikan upvote;
- meneruskan aspirasi ke komite mutu atau pengadaan.

### Celah rancangan saat ini

1. `Feedback` sudah ada di Prisma, tetapi tidak memiliki tabel balasan dan riwayat status.
2. `upvotesCount` hanya berupa counter dan belum mencatat siapa yang melakukan upvote, sehingga kemungkinan upvote ganda.
3. Korelasi 360° belum memiliki model relasi yang jelas dan kuat.
4. Data spreadsheet, webhook, dan integrasi Google belum memiliki source/mapping/audit.
5. Status masih berupa string bebas dan rentan berbeda penamaan antar frontend/backend.
6. Aksi crisis memakai struktur objek yang tidak sepenuhnya sinkron dengan model `CrisisIncident`.
7. Aksi “teruskan ke komite” hanya berupa `alert()` di frontend dan belum ada endpoint transaksional.
8. Data PII perlu dibatasi berdasarkan peran, bukan hanya disembunyikan di UI.
9. Indeks SKM dan matriks korelasi masih memakai nilai statis di UI.
10. Fallback API membuat operasi terlihat berhasil meskipun tidak tersimpan ke backend.

## 3. Teknologi Backend yang Direkomendasikan

- **Runtime**: Node.js 20+.
- **Framework**: NestJS untuk struktur enterprise dan validasi bawaan, atau Express terstruktur sebagai alternatif yang lebih ringan.
- **Database**: PostgreSQL 15+.
- **ORM**: Prisma.
- **Autentikasi**: OIDC/SAML untuk integrasi akun rumah sakit; OAuth2/JWT untuk API service.
- **Realtime**: WebSocket atau Server-Sent Events untuk pembaruan dashboard.
- **Queue**: BullMQ + Redis untuk impor spreadsheet, sinkronisasi kanal, dan AI processing.
- **Audit**: append-only audit log dengan actor, aksi, sebelum/sesudah, IP/device, dan request ID.
- **Dokumentasi**: OpenAPI/Swagger.

## 4. Modul API

Gunakan base `/api/v1` dan tenant rumah sakit pada JWT, bukan dari header `X-Hospital-Code` yang dapat dimanipulasi.

### Feedback

| Method | Endpoint | Fungsi |
|---|---|---|
| `GET` | `/feedbacks` | Daftar dan filter feedback |
| `POST` | `/feedbacks/manual` | Catat VOC manual |
| `POST` | `/feedbacks/internal-voice` | Buat VOE/staf |
| `GET` | `/feedbacks/:id` | Detail feedback |
| `PATCH` | `/feedbacks/:id/status` | Ubah status terkontrol |
| `POST` | `/feedbacks/:id/replies` | Kirim balasan |
| `POST` | `/feedbacks/:id/escalations` | Eskalasi ke unit/manajemen |
| `POST` | `/feedbacks/internal-voice/:id/upvotes` | Toggle upvote sejawat |
| `DELETE` | `/feedbacks/internal-voice/:id/upvotes` | Batalkan upvote |
| `POST` | `/feedbacks/:id/crisis` | Buat atau tautkan insiden krisis |
| `GET` | `/feedbacks/360-matrix` | Ambil korelasi 360° |
| `GET` | `/feedbacks/analytics` | KPI dan agregat analytics |

### Contoh query list

`GET /api/v1/feedbacks?domain=PATIENT_VOICE_VOC&channel=Google%20Reviews&sentiment=Kritis&status=Open&page=1&pageSize=20`

Query `domain=STAFF_VOICE_VOE` dapat memfilter peran, unit, shift, kategori, urgensi, dan waktu.

### Respon standar

```json
{
  "success": true,
  "data": {},
  "meta": {
    "timestamp": "2026-12-06T00:00:00.000Z",
    "requestId": "uuid",
    "page": 1,
    "pageSize": 20,
    "total": 0
  }
}
```

## 5. Perubahan Model Database

Model utama tetap `Feedback`, tetapi perlu penambahan/normalisasi berikut.

### Enum status

```prisma
enum FeedbackStatus {
  OPEN
  IN_PROGRESS
  RESOLVED
  ESCALATED
  CLOSED
}

enum ChannelType {
  PHONE
  FACE_TO_FACE
  SUGGESTION_BOX
  WHATSAPP
  MOBILE_APP
  GOOGLE_REVIEWS
  SPREADSHEET
  WEBHOOK
}
```

Gunakan penyimpanan kode enum untuk status, sedangkan label Bahasa Indonesia dapat dibentuk di service/mapper.

### Model yang disarankan

```prisma
model FeedbackSource {
  id          String    @id @default(uuid())
  feedbackId  String
  feedback    Feedback  @relation(fields: [feedbackId], references: [id], onDelete: Cascade)
  channelType ChannelType
  channelName String
  externalId  String?
  recorderId  String?
  metadata    Json?
  createdAt   DateTime  @default(now())

  @@unique([channelType, externalId])
}

model FeedbackReply {
  id          String   @id @default(uuid())
  feedbackId  String
  feedback    Feedback @relation(fields: [feedbackId], references: [id], onDelete: Cascade)
  actorId     String?
  actorName   String
  draftText   String
  sentText    String
  channel     ChannelType
  deliveryStatus String @default("QUEUED")
  providerRef String?
  sentAt      DateTime?
  createdAt   DateTime @default(now())
}

model FeedbackEscalation {
  id            String   @id @default(uuid())
  feedbackId    String
  feedback      Feedback @relation(fields: [feedbackId], references: [id], onDelete: Cascade)
  fromDeptId    String?
  toDeptId      String?
  toDepartmentName String
  reason        String?
  actorId       String?
  status        String   @default("OPEN")
  createdAt     DateTime @default(now())
  resolvedAt    DateTime?
}

model FeedbackUpvote {
  feedbackId String
  staffId    String
  createdAt  DateTime @default(now())

  @@id([feedbackId, staffId])
}

model FeedbackCorrelation {
  id                 String   @id @default(uuid())
  patientFeedbackId  String
  staffFeedbackId    String
  unitId             String?
  category           String
  correlationScore   Decimal  @db.Decimal(5,2)
  evidenceSummary    String
  status             String   @default("OPEN")
  createdAt          DateTime @default(now())

  @@unique([patientFeedbackId, staffFeedbackId])
}

model ImportJob {
  id          String   @id @default(uuid())
  hospitalId  String
  type        String
  sourceUrl   String?
  sourceName  String?
  status      String   @default("QUEUED")
  importedCount Int    @default(0)
  skippedCount  Int    @default(0)
  errorCount    Int    @default(0)
  errorReport Json?
  requestedBy String?
  startedAt   DateTime?
  finishedAt  DateTime?
  createdAt   DateTime @default(now())
}

model FeedbackAuditEvent {
  id          String   @id @default(uuid())
  hospitalId  String
  feedbackId  String?
  actorId     String?
  action      String
  before      Json?
  after       Json?
  requestId   String?
  ipAddress   String?
  createdAt   DateTime @default(now())
}
```

Penambahan yang disarankan pada `Feedback`:

- `status` menjadi enum `FeedbackStatus`.
- `channelType` menjadi enum dan dipisahkan dari label tampilan.
- `categoryId` sebagai FK normalisasi daripada `staffCategory` string bebas.
- `title` untuk isu VOE/VOC yang perlu ringkasan.
- `severity` terpisah dari sentimen bagi insiden klinis.
- `externalSourceId` dan `sourcePayloadHash` untuk sinkronisasi/idempotensi.
- `resolvedAt`, `resolvedById`, dan `resolutionNote`.
- relasi `replies`, `escalations`, `upvotes`, `correlations`, dan `auditEvents`.

## 6. Integrasi Sumber Data

### Input manual

Validasi:
- VOC: nama pelapor, kanal, departemen, kategori, isi keluhan;
- VOE: role, unit, kategori, urgency, judul, uraian.

Nomor telepon dan RM wajib dienkripsi atau dibatasi sesuai kebijakan PII.

### Spreadsheet

Jangan menyimpan URL Google Sheets mentah sebagai koneksi permanen tanpa kredensial.

Alur:

1. Admin mengirimkan konfigurasi import (provider, URL/file, sheetName, mapping).
2. Backend membuat `ImportJob` dan memasukkannya ke queue.
3. Worker memvalidasi row, melakukan deduplikasi, dan melakukan penyimpanan batch.
4. Worker memperbarui status dan report error.
5. Dashboard menerima pembaruan via WebSocket/SSE.

Gunakan hash payload/`externalId` agar sinkronisasi 15 menit tidak menghasilkan duplikasi.

### WhatsApp dan Google Reviews

Gunakan adapter terpisah untuk setiap kanal, contoh:

- `PhoneAdapter`;
- `WhatsAppAdapter`;
- `GoogleReviewsAdapter`;
- `MobileAppAdapter`;
- `SuggestionBoxAdapter`;
- `SpreadsheetAdapter`.

Setiap adapter menghasilkan payload kanonik yang sama sebelum masuk `FeedbackService`.

## 7. Bisnis Proses dan Aturan

### Upvote VOE

- Upvote unik berdasarkan `(feedbackId, staffId)`.
- Endpoint bersifat toggle.
- Staf anonim pada level tampilan tidak boleh menghilangkan identitas pada audit; actor tetap dicatat internal sesuai kebutuhan penyelidikan.

### Balasan VOC

- Balasan harus disimpan sebagai draft lalu dikirim via provider.
- Ubah status menjadi `RESOLVED` hanya setelah delivery sukses bila respons membutuhkan konfirmasi penerimaan.
- Jika gagal dikirim, status balasan menjadi `FAILED` dan dapat diretry.
- Semua balasan kritis memerlukan audit trail.

### Eskalasi

- Eskalasi membuat `FeedbackEscalation` baru dan memperbarui status feedback.
- Keluhan `Kritis` dapat membuat entitas `CrisisIncident` secara otomatis melalui policy/rule engine.
- Departemen tujuan harus berasal dari master department, bukan free text.

### Pencatatan krisis

Gunakan `CrisisIncident` sebagai entitas utama dan tautkan `feedbackId`.

Saat eskalasi dari Radar:

- isi `sourceOrigin = RADAR_LAYANAN`;
- isi department dari unit feedback;
- isi severity dari sentimen/urgensi;
- buat audit event;
- arahkan ke Crisis Center.

## 8. Analitik dan Korelasi 360°

`GET /feedbacks/analytics` menghitung:

- jumlah VOC kritis yang masih open;
- jumlah VOE urgency tinggi;
- distribusi status;
- distribusi sentimen;
- distribusi kategori per unit;
- tren harian/mingguan;
- rating rata-rata;
- waktu penyelesaian rata-rata;
- korelasi pasien-staf berdasarkan kategori dan unit.

Korelasi 360° sebaiknya tidak dihitung dari hardcoded nilai 94%. Backend dapat menghasilkan skor minimum dari:

- kesamaan kategori 40%;
- kesamaan unit/departement 30%;
- kedekatan waktu 15%;
- frekuensi pola serupa 15%.

Skor final tetap harus memiliki `evidenceSummary` dan dapat ditinjau manual. Korelasi dengan data survei kepuasan tidak boleh dicampur sebagai satu sumber; hasil VOC/VOE harus tetap terpisah dari skor SKM resmi.

## 9. Realtime

Gunakan WebSocket/SSE event:

- `feedback.created`;
- `feedback.updated`;
- `feedback.reply.sent`;
- `feedback.escalated`;
- `feedback.upvoted`;
- `import.completed`;
- `correlation.updated`;
- `crisis.created`.

Event hanya dikirim ke room rumah sakit dan channel sesuai permission module `radar`.

## 10. RBAC dan Keamanan

Level dari frontend:

- `VIEWER`: read-only;
- `EDITOR`: tambah, balas, eskalasi terbatas;
- `ADMIN`: semua aksi module;
- `NO_ACCESS`: tidak dapat membaca module.

Backend tetap melakukan otorisasi pada setiap endpoint. Tidak cukup mengandalkan penyembunyian tombol frontend.

### Permission aksi contoh

- `radar.feedback.read`;
- `radar.feedback.create`;
- `radar.feedback.reply`;
- `radar.feedback.escalate`;
- `radar.staffVoice.create`;
- `radar.staffVoice.upvote`;
- `radar.matrix.read`;
- `radar.analytics.read`;
- `radar.import.manage`.

### PII

Nama, NIK, nomor RM, alamat, dan telepon pasien:

- dienkripsi di database bila disimpan reusable;
- disembunyikan kembali berdasarkan permission;
- tidak ditulis ke log/request body;
- tidak dikirim ke AI tanpa minimisasi dan justifikasi.

Upvote anonim perlu mempertahankan actor internal dalam audit log dengan akses terbatas.

## 11. Resilience Frontend

API client saat ini mengembalikan fallback success. Ini perlu diubah:

- fallback hanya untuk mode read di prototype;
- operasi mutasi tidak boleh mengembalikan success palsu saat network gagal;
- frontend menampilkan status offline/pending, bukan “berhasil terkirim”;
- gunakan optimistic UI dengan rollback bila API gagal;
- error 401/403 tidak boleh disembunyikan;
- idempotency key wajib untuk create, reply, escalation, dan upvote.

## 12. Urutan Implementasi

### Fase 1 — MVP backend radar

1. Setup PostgreSQL, Prisma, autentikasi, RBAC, dan tenant hospital.
2. Selesaikan CRUD Feedback.
3. Pisahkan `PATIENT_VOICE_VOC` dan `STAFF_VOICE_VOE`.
4. Tambah `FeedbackReply`, `FeedbackEscalation`, dan `FeedbackUpvote`.
5. Hubungkan manual create dan quick reply ke database.
6. Tambahkan audit log dasar.

### Fase 2 — Integrasi operasional

1. Queue import spreadsheet.
2. Adapter WhatsApp dan aplikasi pasien.
3. Eskalasi ke department dan crisis incident.
4. WebSocket/SSE realtime.
5. Analytics dan dashboard KPI real dari database.

### Fase 3 — 360° dan AI

1. Model korelasi dan review oleh operator.
2. Reusable adapter AI untuk ringkasan dan draft balasan.
3. Guardrail PII dan disallow AI terhadap diagnosis tanpa verifikasi.
4. Korelasi berbasis aturan, lalu model scoring berbasis data yang tervalidasi.

### Fase 4 — Production hardening

1. PII masking server-side dan encryption.
2. Idempotensi dan retry policy.
3. Observability: OpenTelemetry, logs, metrics, alerts.
4. Backup/restore dan disaster recovery.
5. Test audit trail dan row-level security.

## 13. Pengujian Minimum

- Unit test validasi payload dan permission.
- Integration test PostgreSQL/Prisma.
- Test concurrency upvote supaya counter tidak bisa double-increment.
- Test eskalasi krisis dan status transaction.
- Test deduplikasi spreadsheet.
- Test provider balasan gagal dan retry.
- Test PII masking VIEWER vs ADMIN.
- Test tenant isolation antar rumah sakit.
- Test race condition pada update status dan reply.
- Load test list/filter dan analytics.

## 14. Prioritas Terdekat

Rancangan implementasi pertama sebaiknya difokuskan pada:

1. memperbaiki API client agar tidak mengirim success fallback pada mutasi;
2. menambahkan tabel reply, escalation, upvote, correlation, import job, dan audit;
3. membuat endpoint feedback sesuai daftar di atas;
4. mengganti data state/hardcoded pada Radar dengan fetch API;
5. menyimpan korelasi dan KPI sebagai hasil query backend, bukan nilai statis frontend;
6. membuat satu service transaksional untuk eskalasi ke crisis.
