(function () {
  /* =========================================================
     1. CSS: BLUR PRIVACY, AMBIENT WALLPAPER & HERO STRIP
     ========================================================= */
  if (!document.getElementById('vaultPlusStyle')) {
    const st = document.createElement('style');
    st.id = 'vaultPlusStyle';
    st.textContent = `
      .vp-bg-layer{position:fixed;inset:0;z-index:-1;background-size:cover;background-position:center;opacity:.16;filter:blur(34px) saturate(1.25);transition:background-image .8s ease,opacity .3s;pointer-events:none}
      .vp-bg-layer::after{content:'';position:absolute;inset:0;background:radial-gradient(circle at 50% 25%,rgba(10,13,22,.35),rgba(10,13,22,.94))}
      body.vp-no-decor .vp-bg-layer,body.vp-no-decor .vp-hero{display:none!important}
      .vp-hero{display:flex;align-items:center;gap:12px;background:linear-gradient(135deg,rgba(21,28,43,.88),rgba(14,19,31,.88));border:1px solid var(--line);border-radius:16px;padding:10px 14px;margin-bottom:14px;overflow:hidden;backdrop-filter:blur(8px)}
      .vp-hero-info{min-width:130px;display:flex;flex-direction:column;gap:2px}
      .vp-hero-info b{font-size:.8rem;color:#fff}
      .vp-hero-info span{font-size:.7rem;color:var(--dim)}
      .vp-hero-strip{display:flex;gap:8px;overflow-x:auto;flex:1;padding:2px 0;align-items:center}
      .vp-hero-strip::-webkit-scrollbar{height:4px}
      .vp-hero-strip::-webkit-scrollbar-thumb{background:#28344f;border-radius:3px}
      .vp-hero-thumb{position:relative;width:62px;height:62px;flex-shrink:0;border-radius:11px;overflow:hidden;border:1px solid rgba(62,214,255,.3);cursor:pointer;background:#0a0e16;transition:.18s}
      .vp-hero-thumb:hover{transform:translateY(-2px) scale(1.05);border-color:var(--cyan)}
      .vp-hero-thumb img{width:100%;height:100%;object-fit:cover;display:block}
      .vp-logo-img{width:100%;height:100%;object-fit:cover;border-radius:12px;display:block}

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
      body.vault-blur .vp-bg-layer{opacity:.05!important}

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
     2. AMBIENT BACKGROUND, BRAND AVATAR & SHOWCASE STRIP
     ========================================================= */
  const bgLayer = document.createElement('div');
  bgLayer.className = 'vp-bg-layer';
  document.body.prepend(bgLayer);

  if (localStorage.getItem('vp_no_decor') === '1') document.body.classList.add('vp-no-decor');

  // Pasang ikon karakter di logo kiri atas jika tersedia (fallback ke simbol ◈)
  const logoBox = document.querySelector('.brand .logo');
  if (logoBox) {
    const testImg = new Image();
    testImg.className = 'vp-logo-img';
    testImg.onload = () => { logoBox.innerHTML = ''; logoBox.appendChild(testImg); };
    testImg.src = './icon.png';
  }

  let heroEl = document.getElementById('vpHero');
  if (!heroEl) {
    heroEl = document.createElement('div');
    heroEl.id = 'vpHero';
    heroEl.className = 'vp-hero';
    heroEl.hidden = true;
    heroEl.innerHTML = `
      <div class="vp-hero-info">
        <b>✨ Galeri Highlight</b>
        <span id="vpHeroSub">Sentuh gambar untuk buka</span>
      </div>
      <div class="vp-hero-strip" id="vpHeroStrip"></div>
    `;
    const statsBar = document.getElementById('stats');
    if (statsBar && statsBar.parentNode) statsBar.parentNode.insertBefore(heroEl, statsBar.nextSibling);
  }

  let heroBgList = [];
  let heroBgIdx = 0;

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
      item.className = 'vp-hero-thumb';
      item.title = e.title || 'Open';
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
     3. MODE BLUR (PANIC) & KUNCI PIN WEB
     ========================================================= */
  let isBlurred = localStorage.getItem('vault_blur_mode') === '1';
  if (isBlurred) document.body.classList.add('vault-blur');

  window.toggleVaultBlur = function (force) {
    isBlurred = typeof force === 'boolean' ? force : !isBlurred;
    document.body.classList.toggle('vault-blur', isBlurred);
    localStorage.setItem('vault_blur_mode', isBlurred ? '1' : '0');
    const b = document.getElementById('vpBlurBtn');
    if (b) {
      b.classList.toggle('on', isBlurred);
      b.textContent = isBlurred ? '🙈 Blurred' : '👁 Blur';
    }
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
  lockDiv.className = 'vp-lock';
  lockDiv.id = 'vpLockOverlay';
  lockDiv.innerHTML = `
    <div class="vp-lock-card">
      <h2>🔒 Prompt Vault Terkunci</h2>
      <p id="vpLockMsg">Masukkan PIN Web untuk membuka galeri</p>
      <input class="input" id="vpLockInput" type="password" inputmode="numeric" placeholder="Masukkan PIN…" autocomplete="off" />
      <button class="btn primary" id="vpLockUnlockBtn" style="justify-content:center">Buka Vault</button>
    </div>
  `;
  document.body.appendChild(lockDiv);

  function showWebLockIfNeeded() {
    if (window._androidShimsInstalled) return;
    const savedHash = localStorage.getItem('web_pin_hash');
    if (!savedHash) return;
    lockDiv.classList.add('open');
    document.getElementById('vpLockInput').value = '';
    const check = async () => {
      const val = document.getElementById('vpLockInput').value;
      if (await sha256Hex(val) === savedHash) {
        lockDiv.classList.remove('open');
      } else {
        toast('PIN salah!');
        document.getElementById('vpLockInput').value = '';
      }
    };
    document.getElementById('vpLockUnlockBtn').onclick = check;
    document.getElementById('vpLockInput').onkeydown = ev => { if (ev.key === 'Enter') check(); };
  }

  window.manageWebPin = async function () {
    const hasPin = Boolean(localStorage.getItem('web_pin_hash'));
    if (hasPin) {
      const choice = window.prompt('PIN Web aktif.\nKetik "HAPUS" untuk menghapus PIN, atau ketik PIN baru (min 4 karakter) untuk mengganti:');
      if (!choice) return;
      if (choice.trim().toUpperCase() === 'HAPUS') {
        localStorage.removeItem('web_pin_hash');
        toast('PIN Web dihapus');
      } else if (choice.trim().length >= 4) {
        localStorage.setItem('web_pin_hash', await sha256Hex(choice.trim()));
        toast('PIN Web diperbarui!');
      } else toast('Minimal 4 karakter');
    } else {
      const pin = window.prompt('Buat PIN Web baru (minimal 4 karakter/angka):');
      if (!pin) return;
      if (pin.trim().length < 4) { toast('Minimal 4 karakter'); return; }
      localStorage.setItem('web_pin_hash', await sha256Hex(pin.trim()));
      toast('PIN Web aktif! Tekan 🔒 untuk mengunci kapan saja.');
    }
    updatePinBtnLabel();
  };

  function updatePinBtnLabel() {
    const b = document.getElementById('vpPinBtn');
    if (!b) return;
    b.textContent = localStorage.getItem('web_pin_hash') ? '🔒 Kunci / PIN' : '🔓 Set PIN';
  }

  /* =========================================================
     4. BATCH FIX METADATA LAMA + FILTER BASE MODEL (TANPA LORA)
     ========================================================= */
  function extractModelFromEntry(e) {
    if (e.gen && e.gen.model && e.gen.model !== '[object Object]') return String(e.gen.model).trim();
    const m = String(e.params || '').match(/(?:^|\n)\s*Model:\s*([^,\n]+)/i);
    if (m) {
      const val = m[1].trim();
      if (val && val !== '-' && val !== '[object Object]') return val;
    }
    return '';
  }

  let selectedModelFilter = '';

  function refreshModelDropdown() {
    const sel = document.getElementById('vpModelFilter');
    if (!sel || typeof entries === 'undefined') return;
    const counts = new Map();
    for (const e of entries) {
      const m = extractModelFromEntry(e);
      if (m) counts.set(m, (counts.get(m) || 0) + 1);
    }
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

    const needsFix = e => e.images && e.images.length && (
      !e.metaFixedV2 ||
      !e.params ||
      /Seed:\s*(?:-1|-)(?:,|$)/m.test(e.params) ||
      /Model:\s*\[object Object\]/i.test(e.params)
    );
    let targets = entries.filter(needsFix);
    if (!targets.length) {
      if (!confirm('Semua kartu sudah memakai metadata terbaru. Scan ulang semua kartu?')) return;
      targets = entries.filter(e => e.images && e.images.length);
    } else if (!confirm(`Perbaiki metadata (Seed asli, Model, ADetailer) untuk ${targets.length} kartu lama?`)) {
      return;
    }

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
          if (!file) {
            const src = await resolveSrc(p);
            if (src) {
              const b = await (await fetch(src)).blob();
              file = new File([b], p.split('/').pop() || 'image.png', { type: b.type || 'image/png' });
            }
          }
          if (file) {
            const meta = await readImageMetadata(file);
            if (meta && isUsefulPrompt(meta.positive)) {
              e.prompt = meta.positive;
              if (meta.negative) e.negativePrompt = meta.negative;
              if (meta.params) e.params = meta.params;
              if (meta.gen) e.gen = meta.gen;
              e.metaFixedV2 = true;
              e.updatedAt = Date.now();
              await idb.put('entries', e);
              fixed++;
            } else skipped++;
          } else skipped++;
        } catch (_) { skipped++; }
      }
      await writeVaultJson();
      renderAll();
      toast(`Metadata diperbarui: ${fixed} sukses${skipped ? `, ${skipped} dilewati` : ''}`);
    } finally {
      fixMetaRunning = false; batchCancel = false;
      if (btn) btn.textContent = '🔄 Fix Metadata Lama';
    }
  };

  /* =========================================================
     5. MODE RAKIT PROMPT (MIXER + ACAK FAVORITES) & STATISTIK
     ========================================================= */
  if (!document.getElementById('vpMixerModal')) {
    const mm = document.createElement('div');
    mm.className = 'modal-backdrop'; mm.id = 'vpMixerModal';
    mm.onclick = ev => { if (ev.target === mm) mm.classList.remove('open'); };
    mm.innerHTML = `<div class="modal single"><div class="modal-info">
      <button class="close-x" onclick="document.getElementById('vpMixerModal').classList.remove('open')">×</button>
      <h2>🧩 Rakit / Mix Prompt</h2>
      <div style="font-size:.76rem;color:var(--dim)">Tap tag terbaikmu untuk merangkai prompt baru, atau ambil kombinasi acak dari <b>★ Favorites</b>.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn sm fav" onclick="vpMixFromFavorites()">🎲 Acak dari Favorites</button>
        <button class="btn sm" onclick="vpAddWeightToLast()">⚖ Bobot +0.1 (tag:1.2)</button>
        <button class="btn sm danger" onclick="document.getElementById('vpMixText').value=''">Bersihkan</button>
      </div>
      <div class="vp-chips" id="vpMixChips"></div>
      <textarea class="input" id="vpMixText" style="min-height:130px" placeholder="Hasil rakitan prompt muncul di sini…"></textarea>
      <div class="modal-actions">
        <button class="btn primary" onclick="vpUseMixedPrompt()">Masukkan ke Composer</button>
        <button class="btn" onclick="copyText(document.getElementById('vpMixText').value, 'Prompt rakitan disalin!')">Copy</button>
      </div>
    </div></div>`;
    document.body.appendChild(mm);
  }

  window.openPromptMixer = function () {
    const chips = document.getElementById('vpMixChips');
    const counts = typeof tagCounts === 'function' ? tagCounts() : [];
    const top = counts.map(([t]) => t).filter(t => !isWordBlocked(t)).slice(0, 45);
    chips.innerHTML = top.length
      ? top.map(t => `<button type="button" class="tag" data-mixtag="${esc(t)}">+ ${esc(t)}</button>`).join('')
      : '<span style="font-size:.76rem;color:var(--dim)">Belum ada tag tersimpan.</span>';
    chips.onclick = ev => {
      const b = ev.target.closest('[data-mixtag]');
      if (!b) return;
      const ta = document.getElementById('vpMixText');
      const cur = ta.value.trim();
      ta.value = cur ? `${cur}, ${b.dataset.mixtag}` : b.dataset.mixtag;
    };
    document.getElementById('vpMixerModal').classList.add('open');
  };

  window.vpMixFromFavorites = function () {
    const favs = entries.filter(e => e.starred && (e.tags?.length || e.prompt));
    const pool = favs.length ? favs : entries;
    if (!pool.length) { toast('Belum ada entry'); return; }
    const picks = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    const mixed = [];
    for (const p of picks) {
      const tgs = (p.tags && p.tags.length) ? p.tags : extractTags(p.prompt);
      const chosen = [...tgs].filter(t => !isWordBlocked(t)).sort(() => Math.random() - 0.5).slice(0, 5);
      mixed.push(...chosen);
    }
    const unique = [...new Set(mixed)];
    document.getElementById('vpMixText').value = unique.join(', ');
    toast(`Meracik ${unique.length} tag dari ${picks.length} kartu ${favs.length ? 'Favorites' : ''}`);
  };

  window.vpAddWeightToLast = function () {
    const ta = document.getElementById('vpMixText');
    const parts = ta.value.split(',').map(s => s.trim()).filter(Boolean);
    if (!parts.length) return;
    let last = parts.pop();
    const m = last.match(/^\((.+):([0-9.]+)\)$/);
    if (m) {
      const nextW = Math.min(1.8, Math.round((parseFloat(m[2]) + 0.1) * 10) / 10);
      last = `(${m[1]}:${nextW})`;
    } else {
      last = `(${last}:1.1)`;
    }
    parts.push(last);
    ta.value = parts.join(', ');
  };

  window.vpUseMixedPrompt = function () {
    const txt = document.getElementById('vpMixText').value.trim();
    if (!txt) return;
    resetForm();
    document.getElementById('promptInput').value = txt;
    renderLiveTags(); updateComposerBlockedBanner(); updateMatchBanner();
    document.getElementById('vpMixerModal').classList.remove('open');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!document.getElementById('vpStatsModal')) {
    const sm = document.createElement('div');
    sm.className = 'modal-backdrop'; sm.id = 'vpStatsModal';
    sm.onclick = ev => { if (ev.target === sm) sm.classList.remove('open'); };
    sm.innerHTML = `<div class="modal single"><div class="modal-info">
      <button class="close-x" onclick="document.getElementById('vpStatsModal').classList.remove('open')">×</button>
      <h2>📊 Statistik Vault &amp; AI Review</h2>
      <div id="vpStatsBody" style="display:flex;flex-direction:column;gap:12px"></div>
    </div></div>`;
    document.body.appendChild(sm);
  }

  window.openVaultStats = function () {
    const body = document.getElementById('vpStatsBody');
    const reviewed = entries.filter(e => e.aiReview);
    const avgMatch = reviewed.length ? Math.round(reviewed.reduce((s, e) => s + e.aiReview.matchScore, 0) / reviewed.length) : 0;
    const avgEff = reviewed.length ? Math.round(reviewed.reduce((s, e) => s + e.aiReview.effectivenessScore, 0) / reviewed.length) : 0;

    const modelStats = new Map();
    for (const e of entries) {
      const m = extractModelFromEntry(e) || '(Tanpa Model)';
      const cur = modelStats.get(m) || { count: 0, scoreSum: 0, rev: 0 };
      cur.count++;
      if (e.aiReview) { cur.scoreSum += e.aiReview.matchScore; cur.rev++; }
      modelStats.set(m, cur);
    }
    const topModels = [...modelStats.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8);
    const topTags = (typeof tagCounts === 'function' ? tagCounts() : []).slice(0, 14);

    body.innerHTML = `
      <div class="vp-stat-grid">
        <div class="vp-stat-card"><b>${entries.length}</b><span>Total Kartu</span></div>
        <div class="vp-stat-card"><b>${reviewed.length}</b><span>Sudah AI Review</span></div>
        <div class="vp-stat-card"><b>${reviewed.length ? avgMatch + '%' : '-'}</b><span>Rata-rata Cocok</span></div>
        <div class="vp-stat-card"><b>${reviewed.length ? avgEff + '%' : '-'}</b><span>Rata-rata Efektif</span></div>
      </div>
      <div>
        <div style="font-size:.76rem;font-weight:700;color:var(--cyan);margin-bottom:6px">TOP MODEL DIPAKAI</div>
        <div class="vp-list">${topModels.map(([m, st]) => `<div class="vp-row"><span>${esc(m.slice(0, 34))}</span><b>${st.count} kartu${st.rev ? ` · ${Math.round(st.scoreSum / st.rev)}% cocok` : ''}</b></div>`).join('')}</div>
      </div>
      <div>
        <div style="font-size:.76rem;font-weight:700;color:var(--cyan);margin-bottom:6px">TAG TERBANYAK</div>
        <div class="vp-chips">${topTags.map(([t, c]) => `<span class="tag">${esc(t)} <b>${c}</b></span>`).join('')}</div>
      </div>
    `;
    document.getElementById('vpStatsModal').classList.add('open');
  };

  /* =========================================================
     6. PASANG TOMBOL KE TOPBAR & TOOLBAR + HOOK RENDERGALLERY
     ========================================================= */
  const actions = document.querySelector('.topbar .actions');
  if (actions && !document.getElementById('vpBlurBtn')) {
    const blurBtn = document.createElement('button');
    blurBtn.className = 'btn' + (isBlurred ? ' on' : '');
    blurBtn.id = 'vpBlurBtn';
    blurBtn.textContent = isBlurred ? '🙈 Blurred' : '👁 Blur';
    blurBtn.title = 'Blur semua gambar (tekan B)';
    blurBtn.onclick = () => window.toggleVaultBlur();
    actions.insertBefore(blurBtn, actions.firstChild);

    if (!window._androidShimsInstalled) {
      const pinBtn = document.createElement('button');
      pinBtn.className = 'btn';
      pinBtn.id = 'vpPinBtn';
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
    modSel.className = 'input';
    modSel.id = 'vpModelFilter';
    modSel.style.maxWidth = '185px';
    modSel.onchange = () => { selectedModelFilter = modSel.value; currentPage = 1; renderGallery(); };
    if (sortSel && sortSel.parentNode) sortSel.parentNode.insertBefore(modSel, sortSel.nextSibling);
    else toolbar.appendChild(modSel);

    const mixBtn = document.createElement('button');
    mixBtn.className = 'btn ai';
    mixBtn.textContent = '🧩 Rakit Prompt';
    mixBtn.onclick = () => window.openPromptMixer();
    toolbar.appendChild(mixBtn);

    const statBtn = document.createElement('button');
    statBtn.className = 'btn';
    statBtn.textContent = '📊 Statistik';
    statBtn.onclick = () => window.openVaultStats();
    toolbar.appendChild(statBtn);

    const fixBtn = document.createElement('button');
    fixBtn.className = 'btn';
    fixBtn.id = 'vpFixMetaBtn';
    fixBtn.textContent = '🔄 Fix Metadata Lama';
    fixBtn.onclick = () => window.batchFixOldMetadata();
    toolbar.appendChild(fixBtn);

    const decBtn = document.createElement('button');
    decBtn.className = 'btn';
    decBtn.id = 'vpDecorBtn';
    decBtn.textContent = document.body.classList.contains('vp-no-decor') ? '🎨 Hiasan: OFF' : '🎨 Hiasan: ON';
    decBtn.onclick = () => window.toggleVaultDecor();
    toolbar.appendChild(decBtn);
  }

  // Hook renderGallery agar mendukung Filter Model + refresh dekorasi gambar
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
          const hay = (e.title + ' ' + (e.gender || '') + ' ' + e.prompt + ' ' + (e.negativePrompt || '') + ' ' + (e.params || '') + ' ' + (e.tags || []).join(' ') + ' ' + (e.images || []).join(' ')).toLowerCase();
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