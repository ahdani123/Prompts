(function () {
  /* =========================================================
     1. CSS: WALLPAPER AMBIENT, CAPTION KARTU, BLUR & LOCK
     ========================================================= */
  if (!document.getElementById('vaultPlusStyle')) {
    const st = document.createElement('style');
    st.id = 'vaultPlusStyle';
    st.textContent = `
      .wrap{position:relative;z-index:1}
      .vp-bg-layer{position:fixed;inset:0;z-index:0;background-size:cover;background-position:center;opacity:.30;filter:blur(18px) saturate(1.25);transition:background-image .8s ease,opacity .3s;pointer-events:none}
      .vp-bg-layer::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 25%,rgba(10,13,22,.28),rgba(10,13,22,.90))}
      body.vp-no-decor .vp-bg-layer,body.vp-no-decor .vp-hero{display:none!important}
      .vp-hero{display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,rgba(21,28,43,.88),rgba(14,19,31,.88));border:1px solid var(--line);border-radius:16px;padding:10px 14px;margin-bottom:14px;overflow:hidden;backdrop-filter:blur(8px)}
      .vp-hero[hidden]{display:none!important}
      .vp-hero-info{min-width:130px;display:flex;flex-direction:column;gap:2px}
      .vp-hero-info b{font-size:.82rem;color:#fff}
      .vp-hero-info span{font-size:.7rem;color:var(--dim)}
      .vp-hero-strip{display:flex;gap:8px;overflow-x:auto;flex:1;padding:2px 0;align-items:center}
      .vp-hero-strip::-webkit-scrollbar{height:4px}
      .vp-hero-strip::-webkit-scrollbar-thumb{background:#28344f;border-radius:3px}
      .vp-hero-thumb{position:relative;width:64px;height:64px;flex-shrink:0;border-radius:11px;overflow:hidden;border:1px solid rgba(62,214,255,.35);cursor:pointer;background:#0a0e16;transition:.18s}
      .vp-hero-thumb:hover{transform:translateY(-2px) scale(1.05);border-color:var(--cyan)}
      .vp-hero-thumb img{width:100%;height:100%;object-fit:cover;display:block}
      @media(max-width:640px){
        .vp-hero{flex-direction:column;align-items:stretch;gap:8px}
        .vp-hero-thumb{width:72px;height:72px}
      }
      .vp-logo-img{width:100%;height:100%;object-fit:cover;border-radius:12px;display:block}

      /* Caption langsung di tampilan awal kartu gambar */
      .vp-card-cap{
        position:absolute;left:0;right:0;bottom:0;z-index:2;
        padding:22px 10px 8px;
        background:linear-gradient(to top,rgba(6,9,18,.94) 20%,rgba(6,9,18,.62) 68%,transparent);
        color:#ffd8eb;font-size:.73rem;font-style:italic;line-height:1.35;
        text-shadow:0 1px 4px rgba(0,0,0,.95);
        display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
        pointer-events:none;
      }
      .card-media .face-dot,.card-media .count{bottom:44px!important}
      .vp-modal-cap{
        background:linear-gradient(135deg,rgba(255,122,184,.12),rgba(124,156,255,.10));
        border:1px solid rgba(255,122,184,.32);border-radius:10px;
        padding:9px 12px;font-size:.82rem;font-style:italic;color:#ffd8eb;
        display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;
      }

      /* Mode Blur / Panic Privacy */
      body.vault-blur .card-media img,
      body.vault-blur .tile img,
      body.vault-blur .modal-main,
      body.vault-blur .mt img,
      body.vault-blur .fav-stage img,
      body.vault-blur .fav-thumb img,
      body.vault-blur .fav-gcard-img img,
      body.vault-blur .vp-hero-thumb img,
      body.vault-blur .thumb img{
        filter:blur(22px) brightness(.65)!important;
        transition:filter .2s ease!important;
      }
      body.vault-blur .vp-card-cap{filter:blur(6px);opacity:.25}
      body.vault-blur .vp-bg-layer{opacity:.04!important}

      /* Lock Screen Web */
      .vp-lock{position:fixed;inset:0;z-index:500;background:#0a0d16;display:none;align-items:center;justify-content:center;padding:22px}
      .vp-lock.open{display:flex}
      .vp-lock-card{width:100%;max-width:360px;background:#121824;border:1px solid #232e46;border-radius:18px;padding:24px;display:flex;flex-direction:column;gap:12px;text-align:center}
      .vp-lock-card h2{font-size:1.15rem;color:#fff}
      .vp-lock-card p{font-size:.78rem;color:#8b97b5}

      /* Mixer & Stats */
      .vp-chips{display:flex;flex-wrap:wrap;gap:6px;max-height:150px;overflow-y:auto;padding:4px 0}
      .vp-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}
      .vp-stat-card{background:#0b1019;border:1px solid var(--line);border-radius:10px;padding:10px}
      .vp-stat-card b{display:block;font-size:1.1rem;color:var(--cyan)}
      .vp-stat-card span{font-size:.72rem;color:var(--dim)}
      .vp-list{display:flex;flex-direction:column;gap:6px;max-height:190px;overflow-y:auto}
      .vp-row{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:.78rem;background:#0b1019;border:1px solid #1d263b;border-radius:8px;padding:6px 10px}
    `;
    document.head.appendChild(st);
  }

  /* =========================================================
     2. CAPTION INFORMAL INDONESIA & SENSUAL (AUTO + AI)
     ========================================================= */
  const CAP_POOLS = {
    girl: [
      'Lagi santai gini, yakin cuma mau liatin dari jauh?',
      'Jangan kedip ya, nanti nyesel lho~',
      'Gerah banget nih, temenin ngobrol bentar yuk.',
      'Tatapanku udah cukup bikin kamu salah tingkah belum?',
      'Sini deketan dikit, aku nggak gigit kok~'
    ],
    boy: [
      'Ngapain ngeliatin terus? Sini deketan dikit dong~',
      'Lagi mode manja nih, mau nemenin nggak?',
      'Jangan diem aja dong, bilang kalau suka~',
      'Udah keburu panas nih suasananya, betah kan?',
      'Tatapannya fokus banget ke sini, ada yang mau dibisikin?'
    ],
    couple: [
      'Berdua gini rasanya waktu jalan pelan banget ya~',
      'Deket gini aja udah cukup bikin deg-degan.',
      'Jangan ganggu dulu ya, lagi asyik berduaan nih~'
    ],
    androgynous: [
      'Manis apa nakal nih menurutmu? Tebak aja sendiri~',
      'Liatin aja terus, emang susah berpaling sih ya.',
      'Aura begini emang paling pas buat bikin penasaran~'
    ],
    beach: [
      'Panas pantai kalah sama tatapan ini, setuju nggak?',
      'Angin lautnya adem, tapi suasananya kok makin hangat ya~'
    ],
    ears: [
      'Kupingnya gerak-gerak nih, pengen dielus ya?',
      'Lagi manja banget hari ini, sini elus kepala dulu~'
    ]
  };

  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function getCardCaption(e) {
    if (e.caption && String(e.caption).trim()) return String(e.caption).trim();
    const hay = ((e.prompt || '') + ' ' + (e.tags || []).join(' ')).toLowerCase();
    let pool = CAP_POOLS.girl;
    if (/\b(beach|ocean|sea|sand|swimsuit|bikini)\b/.test(hay)) pool = CAP_POOLS.beach;
    else if (/\b(cat ears|animal ears|fox ears|dog ears|wolf ears)\b/.test(hay)) pool = CAP_POOLS.ears;
    else {
      const g = typeof cleanGender === 'function' ? cleanGender(e.gender || genderFromPath(e.images?.[0] || '')) : '';
      if (g === 'boy' || g === 'boys') pool = CAP_POOLS.boy;
      else if (g === 'couple') pool = CAP_POOLS.couple;
      else if (g === 'androgynous') pool = CAP_POOLS.androgynous;
    }
    return pool[hashStr(e.id || e.title || 'x') % pool.length];
  }

  window.aiGenerateCaption = async function (entryId, { quiet = false } = {}) {
    if (!AI.ready()) return openAISettings();
    if (!dirHandle && savedHandle) await reconnectFolder({ silent: true });
    const e = entries.find(x => x.id === entryId);
    if (!e) return false;

    const btn = document.querySelector(`[data-aicap="${entryId}"]`);
    if (btn) { btn.disabled = true; btn.textContent = '💬 …'; }
    if (!quiet) toast('Membuat caption santai & sensual…');

    try {
      const idx = (modalId === entryId) ? modalIdx : 0;
      const p = e.images && e.images[idx];
      const src = p ? await resolveSrc(p) : '';
      const sys =
        'Kamu adalah pembuat caption karakter anime yang genit, hangat, menggoda ringan, dan santai (obrolan informal Indonesia sehari-hari pakai aku/kamu/nih/dong/yuk/lho~).\n' +
        'Lihat gambar & konteks prompt, lalu tulis SATU kalimat caption singkat (maksimal 12 kata) seolah karakter di gambar sedang menyapa/menggoda viewer.\n' +
        'Aturan: bahasa Indonesia gaul natural, bernuansa playful & sensual ringan tanpa kata vulgar/eksplisit, tanpa tanda kutip, tanpa hashtag, tanpa penjelasan.';
      const parts = [{ text: `Konteks: ${(e.prompt || e.title || '').slice(0, 260)}` }];
      if (src) parts.push(await toVisionPart(src));

      const raw = await callGemini(sys, parts);
      const cap = String(raw).trim().replace(/^["'“”]+|["'“”]+$/g, '').split('\n')[0].trim().slice(0, 120);
      if (cap) {
        e.caption = cap;
        e.captionAI = true;
        e.updatedAt = Date.now();
        await idb.put('entries', e);
        await writeVaultJson();
        renderAll();
        if (modalId === entryId) await renderModal();
        if (!quiet) toast('Caption dibuat!');
        return true;
      }
      return false;
    } catch (err) {
      if (quiet) throw err;
      alert('Gagal buat caption:\n' + err.message);
      return false;
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '💬 Caption AI'; }
    }
  };

  window.editCardCaption = async function (entryId) {
    const e = entries.find(x => x.id === entryId);
    if (!e) return;
    const next = window.prompt('Edit caption kartu:', getCardCaption(e));
    if (next === null) return;
    e.caption = next.trim();
    e.captionAI = Boolean(next.trim());
    e.updatedAt = Date.now();
    await idb.put('entries', e);
    await writeVaultJson();
    renderAll();
    if (modalId === entryId) await renderModal();
    toast(e.caption ? 'Caption disimpan!' : 'Kembali ke caption otomatis');
  };

  let capBatchRunning = false;
  window.batchGenerateCaptions = async function () {
    if (capBatchRunning) { batchCancel = true; return; }
    if (!AI.ready()) return openAISettings();
    let targets = entries.filter(e => !e.captionAI);
    if (!targets.length) {
      if (!confirm(`Semua ${entries.length} kartu sudah punya caption AI. Buat ulang semua?`)) return;
      targets = [...entries];
    } else if (!confirm(`Buat caption obrolan informal & sensual (AI) untuk ${targets.length} kartu?`)) return;

    capBatchRunning = true; batchCancel = false;
    const btn = document.getElementById('vpCapAllBtn');
    let done = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        if (batchCancel) break;
        if (btn) btn.textContent = `⏹ Stop (${i + 1}/${targets.length})`;
        try { if (await window.aiGenerateCaption(targets[i].id, { quiet: true })) done++; } catch (_) {}
        if (i < targets.length - 1 && !batchCancel) await new Promise(r => setTimeout(r, 600));
      }
      toast(`Selesai: ${done} caption AI dibuat!`);
    } finally {
      capBatchRunning = false; batchCancel = false;
      if (btn) btn.textContent = '💬 Caption Semua (AI)';
    }
  };

  /* =========================================================
     3. TOMBOL REFRESH ANTAR-DEVICE
     ========================================================= */
  window.refreshVaultFromCloud = async function () {
    const btn = document.getElementById('vpRefreshBtn');
    if (btn) { btn.disabled = true; btn.textContent = '🔄 Refreshing…'; }
    try {
      if (typeof urlCache !== 'undefined') urlCache.clear();
      if (!dirHandle && !window._androidShimsInstalled && typeof KOOFR !== 'undefined' && KOOFR.ready()) {
        await window.connectKoofrWeb({ quiet: true });
      }
      if (typeof window.syncWithDrive === 'function' && dirHandle) {
        await window.syncWithDrive();
      } else {
        if (dirHandle && typeof pullVaultJson === 'function') await pullVaultJson();
        if (typeof renderAll === 'function') renderAll();
        toast('Tampilan & data diperbarui!');
      }
    } catch (err) {
      toast('Refresh gagal: ' + err.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔄 Refresh'; }
    }
  };

  /* =========================================================
     4. AMBIENT BACKGROUND, BRAND AVATAR & SHOWCASE STRIP
     ========================================================= */
  const bgLayer = document.createElement('div');
  bgLayer.className = 'vp-bg-layer';
  document.body.prepend(bgLayer);

  if (localStorage.getItem('vp_no_decor') === '1') document.body.classList.add('vp-no-decor');

  const logoBox = document.querySelector('.brand .logo');
  if (logoBox) {
    const tryLogo = (src, fallback) => {
      const im = new Image(); im.className = 'vp-logo-img';
      im.onload = () => { logoBox.innerHTML = ''; logoBox.appendChild(im); };
      im.onerror = () => { if (fallback) tryLogo(fallback, null); };
      im.src = src;
    };
    tryLogo('./icon.png', './icon.jpg');
  }

  let heroEl = document.getElementById('vpHero');
  if (!heroEl) {
    heroEl = document.createElement('div');
    heroEl.id = 'vpHero'; heroEl.className = 'vp-hero'; heroEl.hidden = true;
    heroEl.innerHTML = `<div class="vp-hero-info"><b>✨ Galeri Highlight</b><span id="vpHeroSub">Sentuh gambar untuk buka</span></div><div class="vp-hero-strip" id="vpHeroStrip"></div>`;
    const statsBar = document.getElementById('stats');
    if (statsBar && statsBar.parentNode) statsBar.parentNode.insertBefore(heroEl, statsBar.nextSibling);
  }

  let heroBgList = [], heroBgIdx = 0;

  async function refreshDecorImages() {
    if (document.body.classList.contains('vp-no-decor')) return;
    if (typeof entries === 'undefined' || !entries.length) { heroEl.hidden = true; return; }
    const withImgs = entries.filter(e => e.images && e.images.length);
    const favs = withImgs.filter(e => e.starred);
    const pool = (favs.length ? favs : withImgs).slice(0, 10);
    if (!pool.length) { heroEl.hidden = true; return; }

    const strip = document.getElementById('vpHeroStrip');
    if (!strip) return;
    strip.innerHTML = '';
    const nextBg = [];

    for (const e of pool) {
      const cover = e.images[0];
      let src = '';
      if (cover.startsWith('data:') || cover.startsWith('blob:')) src = cover;
      else if (typeof urlCache !== 'undefined' && urlCache.has(cover)) src = urlCache.get(cover);
      else if (typeof dirHandle !== 'undefined' && dirHandle && typeof resolveSrc === 'function') {
        try { src = await resolveSrc(cover); } catch (_) {}
      }
      if (!src) continue;
      nextBg.push(src);
      const item = document.createElement('div');
      item.className = 'vp-hero-thumb'; item.title = e.title || 'Open';
      item.innerHTML = `<img src="${src}" alt="" loading="lazy">`;
      item.onclick = () => typeof openModal === 'function' && openModal(e.id);
      strip.appendChild(item);
    }

    heroBgList = nextBg;
    heroEl.hidden = nextBg.length === 0;
    if (nextBg.length) {
      bgLayer.style.backgroundImage = `url("${nextBg[heroBgIdx % nextBg.length]}")`;
      const sub = document.getElementById('vpHeroSub');
      if (sub) sub.textContent = favs.length ? `${favs.length} Favorites · tap gambar` : `${pool.length} terbaru · tap gambar`;
    }
  }

  setInterval(() => {
    if (heroBgList.length > 1 && !document.body.classList.contains('vp-no-decor') && !document.body.classList.contains('vault-blur')) {
      heroBgIdx = (heroBgIdx + 1) % heroBgList.length;
      bgLayer.style.backgroundImage = `url("${heroBgList[heroBgIdx]}")`;
    }
  }, 8000);

  /* =========================================================
     5. MODE BLUR (PANIC) & KUNCI PIN WEB
     ========================================================= */
  let isBlurred = localStorage.getItem('vault_blur_mode') === '1';
  if (isBlurred) document.body.classList.add('vault-blur');

  window.toggleVaultBlur = function (force) {
    isBlurred = typeof force === 'boolean' ? force : !isBlurred;
    document.body.classList.toggle('vault-blur', isBlurred);
    localStorage.setItem('vault_blur_mode', isBlurred ? '1' : '0');
    const b = document.getElementById('vpBlurBtn');
    if (b) { b.classList.toggle('on', isBlurred); b.textContent = isBlurred ? '🙈 Blurred' : '👁 Blur'; }
  };

  window.toggleVaultDecor = function () {
    const off = document.body.classList.toggle('vp-no-decor');
    localStorage.setItem('vp_no_decor', off ? '1' : '0');
    const b = document.getElementById('vpDecorBtn');
    if (b) b.textContent = off ? '🎨 Hiasan: OFF' : '🎨 Hiasan: ON';
    if (!off) refreshDecorImages();
  };

  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vp_salt::' + str));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  const lockDiv = document.createElement('div');
  lockDiv.className = 'vp-lock'; lockDiv.id = 'vpLockOverlay';
  lockDiv.innerHTML = `<div class="vp-lock-card"><h2>🔒 Prompt Vault Terkunci</h2><p>Masukkan PIN Web untuk membuka galeri</p><input class="input" id="vpLockInput" type="password" inputmode="numeric" placeholder="Masukkan PIN…" autocomplete="off" /><button class="btn primary" id="vpLockUnlockBtn" style="justify-content:center">Buka Vault</button></div>`;
  document.body.appendChild(lockDiv);

  function showWebLockIfNeeded() {
    if (window._androidShimsInstalled) return;
    const savedHash = localStorage.getItem('web_pin_hash');
    if (!savedHash) return;
    lockDiv.classList.add('open');
    document.getElementById('vpLockInput').value = '';
    const check = async () => {
      if (await sha256Hex(document.getElementById('vpLockInput').value) === savedHash) lockDiv.classList.remove('open');
      else { toast('PIN salah!'); document.getElementById('vpLockInput').value = ''; }
    };
    document.getElementById('vpLockUnlockBtn').onclick = check;
    document.getElementById('vpLockInput').onkeydown = ev => { if (ev.key === 'Enter') check(); };
  }

  window.manageWebPin = async function () {
    const hasPin = Boolean(localStorage.getItem('web_pin_hash'));
    if (hasPin) {
      const choice = window.prompt('PIN Web aktif.\nKetik "HAPUS" untuk menghapus PIN, atau ketik PIN baru (min 4 karakter):');
      if (!choice) return;
      if (choice.trim().toUpperCase() === 'HAPUS') { localStorage.removeItem('web_pin_hash'); toast('PIN Web dihapus'); }
      else if (choice.trim().length >= 4) { localStorage.setItem('web_pin_hash', await sha256Hex(choice.trim())); toast('PIN diperbarui!'); }
      else toast('Minimal 4 karakter');
    } else {
      const pin = window.prompt('Buat PIN Web baru (minimal 4 karakter/angka):');
      if (!pin) return;
      if (pin.trim().length < 4) { toast('Minimal 4 karakter'); return; }
      localStorage.setItem('web_pin_hash', await sha256Hex(pin.trim()));
      toast('PIN Web aktif!');
    }
    updatePinBtnLabel();
  };

  function updatePinBtnLabel() {
    const b = document.getElementById('vpPinBtn');
    if (b) b.textContent = localStorage.getItem('web_pin_hash') ? '🔒 Kunci / PIN' : '🔓 Set PIN';
  }

  /* =========================================================
     6. BATCH FIX METADATA LAMA + FILTER BASE MODEL (TANPA LORA)
     ========================================================= */
  function extractModelFromEntry(e) {
    if (e.gen && e.gen.model && e.gen.model !== '[object Object]') return String(e.gen.model).trim();
    const m = String(e.params || '').match(/(?:^|\n)\s*Model:\s*([^,\n]+)/i);
    if (m) { const val = m[1].trim(); if (val && val !== '-' && val !== '[object Object]') return val; }
    return '';
  }

  let selectedModelFilter = '';
  function refreshModelDropdown() {
    const sel = document.getElementById('vpModelFilter');
    if (!sel || typeof entries === 'undefined') return;
    const counts = new Map();
    for (const e of entries) { const m = extractModelFromEntry(e); if (m) counts.set(m, (counts.get(m) || 0) + 1); }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (selectedModelFilter && !counts.has(selectedModelFilter)) selectedModelFilter = '';
    sel.innerHTML = `<option value="">Semua Model (${entries.length})</option>` +
      sorted.map(([m, c]) => `<option value="${esc(m)}">${esc(m.slice(0, 28))} (${c})</option>`).join('');
    sel.value = selectedModelFilter;
  }

  let fixMetaRunning = false;
  window.batchFixOldMetadata = async function () {
    if (fixMetaRunning) { batchCancel = true; return; }
    if (!dirHandle && savedHandle) await reconnectFolder({ silent: true });
    let targets = entries.filter(e => e.images && e.images.length && (!e.metaFixedV2 || !e.params || /Seed:\s*(?:-1|-)(?:,|$)/m.test(e.params) || /Model:\s*\[object Object\]/i.test(e.params)));
    if (!targets.length) {
      if (!confirm('Semua kartu sudah memakai metadata terbaru. Scan ulang semua?')) return;
      targets = entries.filter(e => e.images && e.images.length);
    } else if (!confirm(`Perbaiki metadata untuk ${targets.length} kartu lama?`)) return;

    fixMetaRunning = true; batchCancel = false;
    const btn = document.getElementById('vpFixMetaBtn');
    let fixed = 0, skipped = 0;
    try {
      for (let i = 0; i < targets.length; i++) {
        if (batchCancel) break;
        const e = targets[i];
        if (btn) btn.textContent = `⏹ Stop (${i + 1}/${targets.length})`;
        try {
          const p = e.images[0];
          let file = await getFileByPath(p);
          if (!file) { const src = await resolveSrc(p); if (src) { const b = await (await fetch(src)).blob(); file = new File([b], p.split('/').pop() || 'image.png', { type: b.type || 'image/png' }); } }
          if (file) {
            const meta = await readImageMetadata(file);
            if (meta && isUsefulPrompt(meta.positive)) {
              e.prompt = meta.positive; if (meta.negative) e.negativePrompt = meta.negative;
              if (meta.params) e.params = meta.params; if (meta.gen) e.gen = meta.gen;
              e.metaFixedV2 = true; e.updatedAt = Date.now(); await idb.put('entries', e); fixed++;
            } else skipped++;
          } else skipped++;
        } catch (_) { skipped++; }
      }
      await writeVaultJson(); renderAll();
      toast(`Metadata diperbarui: ${fixed} sukses${skipped ? `, ${skipped} dilewati` : ''}`);
    } finally { fixMetaRunning = false; batchCancel = false; if (btn) btn.textContent = '🔄 Fix Metadata Lama'; }
  };

  /* =========================================================
     7. MODE RAKIT PROMPT & STATISTIK
     ========================================================= */
  if (!document.getElementById('vpMixerModal')) {
    const mm = document.createElement('div');
    mm.className = 'modal-backdrop'; mm.id = 'vpMixerModal';
    mm.onclick = ev => { if (ev.target === mm) mm.classList.remove('open'); };
    mm.innerHTML = `<div class="modal single"><div class="modal-info">
      <button class="close-x" onclick="document.getElementById('vpMixerModal').classList.remove('open')">×</button>
      <h2>🧩 Rakit / Mix Prompt</h2>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn sm fav" onclick="vpMixFromFavorites()">🎲 Acak dari Favorites</button>
        <button class="btn sm" onclick="vpAddWeightToLast()">⚖ Bobot +0.1</button>
        <button class="btn sm danger" onclick="document.getElementById('vpMixText').value=''">Bersihkan</button>
      </div>
      <div class="vp-chips" id="vpMixChips"></div>
      <textarea class="input" id="vpMixText" style="min-height:130px" placeholder="Hasil rakitan prompt…"></textarea>
      <div class="modal-actions">
        <button class="btn primary" onclick="vpUseMixedPrompt()">Masukkan ke Composer</button>
        <button class="btn" onclick="copyText(document.getElementById('vpMixText').value, 'Disalin!')">Copy</button>
      </div>
    </div></div>`;
    document.body.appendChild(mm);
  }

  window.openPromptMixer = function () {
    const chips = document.getElementById('vpMixChips'), top = (typeof tagCounts === 'function' ? tagCounts() : []).map(([t]) => t).filter(t => !isWordBlocked(t)).slice(0, 45);
    chips.innerHTML = top.length ? top.map(t => `<button type="button" class="tag" data-mixtag="${esc(t)}">+ ${esc(t)}</button>`).join('') : '<span style="font-size:.76rem;color:var(--dim)">Belum ada tag.</span>';
    chips.onclick = ev => { const b = ev.target.closest('[data-mixtag]'); if (!b) return; const ta = document.getElementById('vpMixText'); ta.value = ta.value.trim() ? `${ta.value.trim()}, ${b.dataset.mixtag}` : b.dataset.mixtag; };
    document.getElementById('vpMixerModal').classList.add('open');
  };
  window.vpMixFromFavorites = function () {
    const favs = entries.filter(e => e.starred && (e.tags?.length || e.prompt)), pool = favs.length ? favs : entries;
    if (!pool.length) return toast('Belum ada entry');
    const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 3), mixed = [];
    for (const p of picks) mixed.push(...[...((p.tags && p.tags.length) ? p.tags : extractTags(p.prompt))].filter(t => !isWordBlocked(t)).sort(() => Math.random() - 0.5).slice(0, 5));
    const unique = [...new Set(mixed)]; document.getElementById('vpMixText').value = unique.join(', ');
    toast(`Meracik ${unique.length} tag!`);
  };
  window.vpAddWeightToLast = function () {
    const ta = document.getElementById('vpMixText'), parts = ta.value.split(',').map(s => s.trim()).filter(Boolean);
    if (!parts.length) return; let last = parts.pop(); const m = last.match(/^\((.+):([0-9.]+)\)$/);
    last = m ? `(${m[1]}:${Math.min(1.8, Math.round((parseFloat(m[2]) + 0.1) * 10) / 10)})` : `(${last}:1.1)`;
    parts.push(last); ta.value = parts.join(', ');
  };
  window.vpUseMixedPrompt = function () {
    const txt = document.getElementById('vpMixText').value.trim(); if (!txt) return;
    resetForm(); document.getElementById('promptInput').value = txt;
    renderLiveTags(); updateComposerBlockedBanner(); updateMatchBanner();
    document.getElementById('vpMixerModal').classList.remove('open'); window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!document.getElementById('vpStatsModal')) {
    const sm = document.createElement('div'); sm.className = 'modal-backdrop'; sm.id = 'vpStatsModal';
    sm.onclick = ev => { if (ev.target === sm) sm.classList.remove('open'); };
    sm.innerHTML = `<div class="modal single"><div class="modal-info"><button class="close-x" onclick="document.getElementById('vpStatsModal').classList.remove('open')">×</button><h2>📊 Statistik Vault &amp; AI Review</h2><div id="vpStatsBody" style="display:flex;flex-direction:column;gap:12px"></div></div></div>`;
    document.body.appendChild(sm);
  }
  window.openVaultStats = function () {
    const body = document.getElementById('vpStatsBody'), reviewed = entries.filter(e => e.aiReview);
    const avgMatch = reviewed.length ? Math.round(reviewed.reduce((s, e) => s + e.aiReview.matchScore, 0) / reviewed.length) : 0;
    const avgEff = reviewed.length ? Math.round(reviewed.reduce((s, e) => s + e.aiReview.effectivenessScore, 0) / reviewed.length) : 0;
    const modelStats = new Map();
    for (const e of entries) { const m = extractModelFromEntry(e) || '(Tanpa Model)', cur = modelStats.get(m) || { count:0, scoreSum:0, rev:0 }; cur.count++; if (e.aiReview) { cur.scoreSum += e.aiReview.matchScore; cur.rev++; } modelStats.set(m, cur); }
    const topModels = [...modelStats.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8);
    const topTags = (typeof tagCounts === 'function' ? tagCounts() : []).slice(0, 14);
    body.innerHTML = `
      <div class="vp-stat-grid">
        <div class="vp-stat-card"><b>${entries.length}</b><span>Total Kartu</span></div>
        <div class="vp-stat-card"><b>${reviewed.length}</b><span>Sudah AI Review</span></div>
        <div class="vp-stat-card"><b>${reviewed.length ? avgMatch + '%' : '-'}</b><span>Rata-rata Cocok</span></div>
        <div class="vp-stat-card"><b>${reviewed.length ? avgEff + '%' : '-'}</b><span>Rata-rata Efektif</span></div>
      </div>
      <div><div style="font-size:.76rem;font-weight:700;color:var(--cyan);margin-bottom:6px">TOP MODEL DIPAKAI</div><div class="vp-list">${topModels.map(([m, st]) => `<div class="vp-row"><span>${esc(m.slice(0, 34))}</span><b>${st.count} kartu${st.rev ? ` · ${Math.round(st.scoreSum / st.rev)}% cocok` : ''}</b></div>`).join('')}</div></div>
      <div><div style="font-size:.76rem;font-weight:700;color:var(--cyan);margin-bottom:6px">TAG TERBANYAK</div><div class="vp-chips">${topTags.map(([t, c]) => `<span class="tag">${esc(t)} <b>${c}</b></span>`).join('')}</div></div>`;
    document.getElementById('vpStatsModal').classList.add('open');
  };

  /* =========================================================
     8. HOOK CARDHTML (CAPTION), RENDERMODAL & PASANG TOMBOL
     ========================================================= */
  if (typeof cardHTML === 'function') {
    const origCardHTML = window.cardHTML;
    window.cardHTML = function (e) {
      let html = origCardHTML(e);
      if (e.images && e.images.length) {
        const cap = getCardCaption(e);
        const capHtml = `<div class="vp-card-cap" title="${esc(cap)}">💬 ${esc(cap)}</div>`;
        html = html.replace('</button>\n       </div>', `</button>\n       ${capHtml}\n       </div>`);
        if (!html.includes('vp-card-cap')) {
          html = html.replace('</button></div>', `</button>${capHtml}</div>`);
        }
      }
      return html;
    };
    cardHTML = window.cardHTML;
  }

  if (typeof renderModal === 'function') {
    const prevRenderModal = window.renderModal;
    window.renderModal = async function () {
      await prevRenderModal();
      const e = entries.find(x => x.id === modalId);
      const info = document.getElementById('modalInfo');
      if (!e || !info) return;
      const cap = getCardCaption(e);
      if (!info.querySelector('.vp-modal-cap')) {
        const capDiv = document.createElement('div');
        capDiv.className = 'vp-modal-cap';
        capDiv.innerHTML = `<span>💬 ${esc(cap)}</span><div style="display:flex;gap:5px"><button class="btn sm ai" data-aicap="${e.id}" onclick="aiGenerateCaption('${e.id}')">💬 Caption AI</button><button class="btn sm" onclick="editCardCaption('${e.id}')">✏️</button></div>`;
        const tagsEl = info.querySelector('.card-tags');
        if (tagsEl) info.insertBefore(capDiv, tagsEl);
        else info.appendChild(capDiv);
      }
    };
    renderModal = window.renderModal;
  }

  const actions = document.querySelector('.topbar .actions');
  if (actions && !document.getElementById('vpRefreshBtn')) {
    const refBtn = document.createElement('button');
    refBtn.className = 'btn primary'; refBtn.id = 'vpRefreshBtn';
    refBtn.textContent = '🔄 Refresh';
    refBtn.title = 'Tarik gambar/update terbaru dari perangkat lain via Cloud';
    refBtn.onclick = () => window.refreshVaultFromCloud();
    actions.insertBefore(refBtn, actions.firstChild);

    const blurBtn = document.createElement('button');
    blurBtn.className = 'btn' + (isBlurred ? ' on' : ''); blurBtn.id = 'vpBlurBtn';
    blurBtn.textContent = isBlurred ? '🙈 Blurred' : '👁 Blur';
    blurBtn.onclick = () => window.toggleVaultBlur();
    actions.insertBefore(blurBtn, refBtn.nextSibling);

    if (!window._androidShimsInstalled) {
      const pinBtn = document.createElement('button');
      pinBtn.className = 'btn'; pinBtn.id = 'vpPinBtn';
      pinBtn.onclick = () => {
        if (localStorage.getItem('web_pin_hash')) {
          if (confirm('Kunci Vault sekarang?\n(Tekan Cancel untuk Ubah/Hapus PIN)')) showWebLockIfNeeded();
          else window.manageWebPin();
        } else window.manageWebPin();
      };
      actions.insertBefore(pinBtn, blurBtn.nextSibling);
      updatePinBtnLabel();
    }
  }

  const toolbar = document.querySelector('.toolbar');
  if (toolbar && !document.getElementById('vpModelFilter')) {
    const sortSel = document.getElementById('sortSelect');
    const modSel = document.createElement('select');
    modSel.className = 'input'; modSel.id = 'vpModelFilter'; modSel.style.maxWidth = '185px';
    modSel.onchange = () => { selectedModelFilter = modSel.value; currentPage = 1; renderGallery(); };
    if (sortSel && sortSel.parentNode) sortSel.parentNode.insertBefore(modSel, sortSel.nextSibling);
    else toolbar.appendChild(modSel);

    const mixBtn = document.createElement('button'); mixBtn.className = 'btn ai'; mixBtn.textContent = '🧩 Rakit Prompt'; mixBtn.onclick = () => window.openPromptMixer(); toolbar.appendChild(mixBtn);
    const capAllBtn = document.createElement('button'); capAllBtn.className = 'btn ai'; capAllBtn.id = 'vpCapAllBtn'; capAllBtn.textContent = '💬 Caption Semua (AI)'; capAllBtn.onclick = () => window.batchGenerateCaptions(); toolbar.appendChild(capAllBtn);
    const statBtn = document.createElement('button'); statBtn.className = 'btn'; statBtn.textContent = '📊 Statistik'; statBtn.onclick = () => window.openVaultStats(); toolbar.appendChild(statBtn);
    const fixBtn = document.createElement('button'); fixBtn.className = 'btn'; fixBtn.id = 'vpFixMetaBtn'; fixBtn.textContent = '🔄 Fix Metadata Lama'; fixBtn.onclick = () => window.batchFixOldMetadata(); toolbar.appendChild(fixBtn);
    const decBtn = document.createElement('button'); decBtn.className = 'btn'; decBtn.id = 'vpDecorBtn'; decBtn.textContent = document.body.classList.contains('vp-no-decor') ? '🎨 Hiasan: OFF' : '🎨 Hiasan: ON'; decBtn.onclick = () => window.toggleVaultDecor(); toolbar.appendChild(decBtn);
  }

  if (typeof renderGallery === 'function') {
    window.renderGallery = function () {
      refreshModelDropdown();
      const q = $('searchInput').value.trim().toLowerCase(), sort = $('sortSelect').value;
      $('clearFiltersBtn').hidden = !Boolean(q || favOnly || activeTags.size || activeGender || selectedModelFilter);
      $('gallery').classList.toggle('fit', fitMode); $('fitBtn').classList.toggle('on', fitMode); $('perPageSelect').value = String(perPage);

      const searchFavTagList = entries.filter(e => {
        if (favOnly && !e.starred) return false;
        if (selectedModelFilter && extractModelFromEntry(e) !== selectedModelFilter) return false;
        if (activeTags.size) { const et = e.tags || []; for (const t of activeTags) if (!et.includes(t)) return false; }
        if (q) {
          const hay = (e.title + ' ' + (e.caption || '') + ' ' + (e.gender || '') + ' ' + e.prompt + ' ' + (e.negativePrompt || '') + ' ' + (e.params || '') + ' ' + (e.tags || []).join(' ') + ' ' + (e.images || []).join(' ')).toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      renderGenderTabs(searchFavTagList);
      let list = searchFavTagList.filter(e => !activeGender || (activeGender === '__none__' ? !cleanGender(e.gender || genderFromPath(e.images?.[0] || '')) : cleanGender(e.gender || genderFromPath(e.images?.[0] || '')) === activeGender));
      if (sort === 'newest') list.sort((a, b) => b.createdAt - a.createdAt);
      else if (sort === 'oldest') list.sort((a, b) => a.createdAt - b.createdAt);
      else if (sort === 'az') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
      else if (sort === 'fav') list.sort((a, b) => (b.starred ? 1 : 0) - (a.starred ? 1 : 0) || b.createdAt - a.createdAt);

      lastListIds = list.map(x => x.id);
      const total = list.length, totalPages = perPage > 0 ? Math.max(1, Math.ceil(total / perPage)) : 1;
      if (currentPage > totalPages) currentPage = totalPages; if (currentPage < 1) currentPage = 1;
      const start = perPage > 0 ? (currentPage - 1) * perPage : 0, end = perPage > 0 ? Math.min(total, start + perPage) : total, pageItems = list.slice(start, end);
      $('pageInfo').textContent = total ? (perPage > 0 && total > perPage ? `Showing ${start + 1}–${end} of ${total}` : `${total} item(s)`) : '0 items';
      const g = $('gallery'), empty = $('empty');
      if (!pageItems.length) { g.innerHTML = ''; empty.hidden = false; $('pagination').innerHTML = ''; refreshDecorImages(); return; }
      empty.hidden = true; g.innerHTML = pageItems.map(cardHTML).join('');
      renderPagination(total, totalPages);
      hydrateCovers().then(refreshDecorImages);
    };
    renderGallery = window.renderGallery;
  }

  const clrBtn = document.getElementById('clearFiltersBtn');
  if (clrBtn) {
    clrBtn.addEventListener('click', () => {
      selectedModelFilter = '';
      const modSel = document.getElementById('vpModelFilter');
      if (modSel) modSel.value = '';
    });
  }

  document.addEventListener('keydown', ev => {
    const typing = document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA');
    if (!typing && (ev.key === 'b' || ev.key === 'B')) window.toggleVaultBlur();
  });

  showWebLockIfNeeded();
  if (typeof renderGallery === 'function') renderGallery();
})();