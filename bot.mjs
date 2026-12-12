import { chromium } from 'playwright';

const GAME_URL = 'https://labyrinth.gt.tc/';
const EMAIL = process.env.LABYRINTH_EMAIL || '';
const PASSWORD = process.env.LABYRINTH_PASS || '';
const DURATION_MINUTES = Number(process.env.BOT_DURATION_MINUTES || 25);
const HP_RETREAT_PCT = Number(process.env.HP_RETREAT_PCT || 25);
const HP_DEFENSIVE_PCT = Number(process.env.HP_DEFENSIVE_PCT || 50);
const DEFAULT_STRATEGY = process.env.DEFAULT_STRATEGY || 'Aggressive';
const RIVAL_DECISION = process.env.RIVAL_DECISION || 'SPARE'; // SPARE | EXECUTE

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(msg) {
  const ts = new Date().toISOString().replace('T', ' ').slice(0, 19);
  console.log(`[${ts}] ${msg}`);
}

async function run() {
  log(`Memulai Labyrinth Cloud Bot (durasi target: ${DURATION_MINUTES} menit)...`);

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  });

  const page = await context.newPage();
  await page.goto(GAME_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });

  // Tunggu sampai layar landing atau HUD muncul (mengatasi delay challenge hosting)
  await page.waitForSelector('#screenLanding, #hudVessel', { timeout: 45000 });
  log('Halaman game berhasil dimuat.');

  // Login jika berada di layar landing
  const isLandingVisible = await page.evaluate(() => {
    const el = document.getElementById('screenLanding');
    return el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
  });

  if (isLandingVisible) {
    if (EMAIL && PASSWORD) {
      log('Mencoba login ke mode Online...');
      await page.fill('#landAuthEmail', EMAIL);
      await page.fill('#landAuthPass', PASSWORD);
      await page.click('#btnLandLogin');
      await page.waitForSelector('#hudVessel, #screenCreation', { timeout: 30000 });
      log('Login berhasil.');
    } else {
      log('LABYRINTH_EMAIL/PASS kosong, masuk ke mode Offline Solo (progres tidak tersimpan di cloud)...');
      await page.click('#btnLandGuest');
      await page.waitForSelector('#hudVessel, #screenCreation', { timeout: 20000 });
    }
  }

  const endTime = Date.now() + DURATION_MINUTES * 60 * 1000;
  let lastState = '';

  while (Date.now() < endTime) {
    try {
      const result = await page.evaluate(
        ({ hpRetreat, hpDef, defaultStrat, rivalChoice }) => {
          const isVisible = (el) => {
            if (!el) return false;
            const s = window.getComputedStyle(el);
            return s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0' && el.offsetParent !== null;
          };

          const getVisibleButtons = (root = document) =>
            Array.from(root.querySelectorAll('button, [role="button"], .btn')).filter(
              (el) => isVisible(el) && !el.disabled
            );

          const findBtn = (keywords, root = document) => {
            const list = Array.isArray(keywords) ? keywords : [keywords];
            const btns = getVisibleButtons(root);
            for (const kw of list) {
              const lower = kw.toLowerCase();
              const found = btns.find((b) => (b.innerText || b.textContent || '').toLowerCase().includes(lower));
              if (found) return found;
            }
            return null;
          };

          // 1. Cek Modal Rival (Spare / Execute)
          const spareBtn = findBtn(['spare (let flee)', 'spare']);
          const execBtn = findBtn(['execute (kill', 'execute']);
          if (spareBtn && execBtn) {
            if (rivalChoice === 'EXECUTE') {
              execBtn.click();
              return 'RIVAL: EXECUTE';
            }
            spareBtn.click();
            return 'RIVAL: SPARE';
          }

          // 2. Cek Modal Heal
          const healConfirm = findBtn(['rest & heal', 'heal full', 'full heal', 'rest at inn', 'confirm heal']);
          if (healConfirm) {
            healConfirm.click();
            return 'CITY: HEALED';
          }

          // 3. Cek Expedition Orders
          const issueBtn = findBtn(['issue orders & enter labyrinth', 'issue orders']);
          if (issueBtn) {
            issueBtn.click();
            return 'EXPEDITION: ENTERING';
          }

          // Baca HP% dari #hudVessel
          const vesselEl = document.getElementById('hudVessel');
          let hpPct = 100;
          if (vesselEl) {
            const text = (vesselEl.innerText || '').replace(/\s+/g, ' ');
            const m = text.match(/HP\s*:?\s*(\d+)\s*\/\s*(\d+)/i);
            if (m && Number(m[2]) > 0) {
              hpPct = Math.round((Number(m[1]) / Number(m[2])) * 100);
            } else {
              const bars = vesselEl.querySelectorAll('[style*="width"]');
              if (bars.length >= 1) {
                const w = parseFloat(bars[0].style.width);
                if (!isNaN(w)) hpPct = Math.round(w);
              }
            }
          }

          // 4. Cek di dalam Dungeon
          const retreatBtn = document.getElementById('btnRetreatCity');
          const stratGroup = document.getElementById('strategyGroup');
          if (isVisible(retreatBtn) || isVisible(stratGroup)) {
            if (hpPct <= hpRetreat && isVisible(retreatBtn)) {
              retreatBtn.click();
              return `DUNGEON: RETREAT (HP ${hpPct}%)`;
            }

            const targetStrat = hpPct <= hpDef ? 'Defensive' : defaultStrat;
            if (stratGroup) {
              const active = stratGroup.querySelector('.active, .selected, [aria-pressed="true"]');
              const activeText = active ? (active.innerText || '').toLowerCase() : '';
              if (!activeText.includes(targetStrat.toLowerCase())) {
                const sBtn = findBtn(targetStrat, stratGroup);
                if (sBtn) sBtn.click();
              }
            }
            return `DUNGEON: ${targetStrat.toUpperCase()} (HP ${hpPct}%)`;
          }

          // 5. Cek di City Hub
          const enterBtn = findBtn(['enter labyrinth dungeon', 'enter labyrinth']);
          if (enterBtn) {
            if (hpPct < 95) {
              const innBtn = findBtn(['sanctum inn', 'inn (heal)', 'heal']);
              if (innBtn) {
                innBtn.click();
                return `CITY: OPENING INN (HP ${hpPct}%)`;
              }
            }
            enterBtn.click();
            return `CITY: OPENING EXPEDITION (HP ${hpPct}%)`;
          }

          return 'IDLE / TRANSITION';
        },
        {
          hpRetreat: HP_RETREAT_PCT,
          hpDef: HP_DEFENSIVE_PCT,
          defaultStrat: DEFAULT_STRATEGY,
          rivalChoice: RIVAL_DECISION
        }
      );

      if (result !== lastState) {
        log(result);
        lastState = result;
      }
    } catch (err) {
      log(`Peringatan loop: ${err.message}`);
    }

    await sleep(1000);
  }

  // Retreat aman sebelum menutup browser agar progres tersimpan rapi di kota
  log('Waktu sesi habis. Mengamankan karakter kembali ke kota...');
  await page.evaluate(() => {
    const btn = document.getElementById('btnRetreatCity');
    if (btn && btn.offsetParent !== null) btn.click();
  });
  await sleep(3000);

  await browser.close();
  log('Sesi bot selesai.');
}

run().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
