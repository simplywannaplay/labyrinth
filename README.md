# Labyrinth Cloud Bot (Gratis via GitHub Actions)

Bot ini menjalankan **Constellation of the Labyrinth** (`https://labyrinth.gt.tc/`) secara otomatis di server GitHub tanpa perlu menyalakan komputer.

## Cara Setup (Gratis, Tanpa Kartu Kredit)

1. Buat repository baru di GitHub (disarankan **Private** agar aman; jatah gratis GitHub Actions adalah 2.000 menit/bulan, atau *unlimited* jika Public).
2. Ekstrak seluruh isi ZIP ini (termasuk folder `.github/workflows/labyrinth-bot.yml`) dan upload/push ke repository tersebut.
3. Buka tab **Settings → Secrets and variables → Actions** di repository GitHub kamu, lalu tambahkan **New repository secret**:
   - `LABYRINTH_EMAIL`: email akun Online game kamu
   - `LABYRINTH_PASS`: kata sandi akun Online game kamu
4. Buka tab **Actions → Labyrinth Auto-Play Bot → Run workflow** untuk mencoba langsung, atau biarkan berjalan otomatis sesuai jadwal `cron` (setiap 2 jam selama 25 menit per sesi).

> **Catatan:** Pastikan akun game sudah melewati layar pembuatan karakter awal (*Seal Constellation Contract*) terlebih dahulu agar bot bisa langsung masuk ke City Hub/Dungeon.
