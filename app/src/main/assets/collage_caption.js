(function () {
  if (document.getElementById('vpCollageModal')) return;

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.id = 'vpCollageModal';
  modal.onclick = ev => { if (ev.target === modal) modal.classList.remove('open'); };
  modal.innerHTML = `
    <div class="modal single" style="max-width:640px">
      <div class="modal-info">
        <button class="close-x" onclick="document.getElementById('vpCollageModal').classList.remove('open')">×</button>
        <h2>🖼 Kolase Batch (Manual ke Venice Web)</h2>
        <div style="font-size:.76rem;color:var(--dim)">
          Gabungkan beberapa kartu jadi <b>1 gambar bernomor</b> untuk dikirim ke web <b>venice.ai</b> gratis, lalu paste jawaban bernomornya ke bawah.
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <select class="input" id="vpColCount" style="width:auto;padding:6px 10px;font-size:.8rem">
            <option value="6">6 kartu (2×3)</option>
            <option value="9">9 kartu (3×3)</option>
            <option value="10" selected>10 kartu (2×5)</option>
            <option value="12">12 kartu (3×4)</option>
          </select>
          <button class="btn primary sm" id="vpColBuildBtn" onclick="buildVeniceCollage(false)">🎨 Buat Kolase</button>
          <button class="btn sm" onclick="buildVeniceCollage(true)" title="Lewati batch ini dan ambil kartu berikutnya">⏭ Batch Berikutnya</button>
        </div>

        <div id="vpColStatus" style="font-size:.75rem;color:var(--cyan)"></div>
        <div style="text-align:center;background:#070a12;border:1px solid var(--line);border-radius:12px;padding:8px;max-height:260px;overflow:auto">
          <img id="vpColPreview" style="max-width:100%;border-radius:8px;display:none" alt="Preview Kolase" />
          <div id="vpColPlaceholder" style="padding:26px 10px;font-size:.78rem;color:var(--dim)">Tekan <b>🎨 Buat Kolase</b> untuk membuat gambar bernomor.</div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn primary sm" id="vpColDlBtn" onclick="downloadVeniceCollage()" disabled>⬇️ Download Kolase</button>
          <button class="btn sm" id="vpColShareBtn" onclick="shareVeniceCollage()" style="display:none">📤 Share ke App</button>
          <button class="btn ai sm" id="vpColCopyPromptBtn" onclick="copyVeniceCollagePrompt()" disabled>📋 Copy Prompt untuk Venice</button>
        </div>

        <div style="border-top:1px solid var(--line);padding-top:10px;margin-top:4px;display:flex;flex-direction:column;gap:6px">
          <label style="font-size:.76rem;font-weight:700;color:var(--cyan)">Paste Jawaban Bernomor dari Venice (1. ... 2. ...):</label>
          <textarea class="input" id="vpColReply" style="min-height:110px;font-size:.8rem" placeholder="1. Caption kartu 1...\n2. Caption kartu 2...\n..."></textarea>
          <div class="modal-actions">
            <button class="btn primary" onclick="applyVeniceCollageCaptions()">✅ Terapkan Caption ke Kartu</button>
          </div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  let currentBlob = null;
  let currentPromptText = '';
  let batchOffset = 0;

  function loadStoredBatchIds() {
    try { return JSON.parse(localStorage.getItem('vp_collage_batch_ids') || '[]'); } catch (_) { return []; }
  }
  function saveStoredBatchIds(ids) {
    localStorage.setItem('vp_collage_batch_ids', JSON.stringify(ids));
  }

  function genderTagOf(e) {
    const g = typeof cleanGender === 'function' ? cleanGender(e.gender || genderFromPath(e.images?.[0] || '')) : '';
    if (g === 'girl') return 'cewek (pakai dia/-nya/cewek ini)';
    if (g === 'boy') return 'cowok (pakai dia/-nya/cowok ini)';
    if (g === 'couple' || g === 'girls' || g === 'boys') return 'pasangan/grup (pakai mereka/-nya)';
    if (g === 'androgynous') return 'androgini (pakai dia/-nya)';
    return 'karakter (pakai dia/-nya)';
  }

  window.openCollageCaptionTool = function () {
    const prevIds = loadStoredBatchIds();
    const st = document.getElementById('vpColStatus');
    if (prevIds.length && !currentBlob) {
      st.textContent = `Batch terakhir (${prevIds.length} kartu) masih tersimpan — kamu bisa langsung paste jawabannya di bawah atau buat kolase baru.`;
    }
    document.getElementById('vpColShareBtn').style.display = (navigator.share && navigator.canShare) ? 'inline-flex' : 'none';
    modal.classList.add('open');
  };

  window.buildVeniceCollage = async function (nextSlice = false) {
    if (!dirHandle && typeof savedHandle !== 'undefined' && savedHandle && typeof reconnectFolder === 'function') {
      await reconnectFolder({ silent: true });
    }
    const count = parseInt(document.getElementById('vpColCount').value, 10) || 10;
    const eligible = entries.filter(e => e.images && e.images.length && e.captionSource !== 'venice' && e.captionSource !== 'manual');
    const pool = eligible.length ? eligible : entries.filter(e => e.images && e.images.length);
    if (!pool.length) { toast('Belum ada kartu bergambar'); return; }

    if (nextSlice) batchOffset += count;
    else batchOffset = 0;
    if (batchOffset >= pool.length) batchOffset = 0;

    const batch = pool.slice(batchOffset, batchOffset + count);
    const btn = document.getElementById('vpColBuildBtn');
    const st = document.getElementById('vpColStatus');
    btn.disabled = true; btn.textContent = 'Membuat kolase…';
    st.textContent = `Menyiapkan ${batch.length} gambar…`;

    try {
      const cols = batch.length <= 6 ? 2 : (batch.length === 10 ? 2 : 3);
      const rows = Math.ceil(batch.length / cols);
      const tileW = 420, tileH = 420, gap = 8;

      const canvas = document.createElement('canvas');
      canvas.width = cols * tileW + (cols + 1) * gap;
      canvas.height = rows * tileH + (rows + 1) * gap;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a0d16';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const usedIds = [];
      const promptLines = [];

      for (let i = 0; i < batch.length; i++) {
        const e = batch[i];
        const num = i + 1;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = gap + col * (tileW + gap);
        const y = gap + row * (tileH + gap);

        ctx.fillStyle = '#121824';
        ctx.fillRect(x, y, tileW, tileH);

        const cover = e.images[0];
        let src = '';
        if (cover.startsWith('data:') || cover.startsWith('blob:')) src = cover;
        else if (typeof urlCache !== 'undefined' && urlCache.has(cover)) src = urlCache.get(cover);
        else if (typeof resolveSrc === 'function') src = await resolveSrc(cover);

        if (src) {
          try {
            const img = await new Promise((res, rej) => {
              const im = new Image();
              im.onload = () => res(im);
              im.onerror = rej;
              im.src = src;
            });
            const scale = Math.min(tileW / img.width, tileH / img.height);
            const dw = img.width * scale, dh = img.height * scale;
            ctx.drawImage(img, x + (tileW - dw) / 2, y + (tileH - dh) / 2, dw, dh);
          } catch (_) {}
        }

        // Badge angka besar kontras tinggi di pojok kiri atas tiap kotak
        const label = String(num);
        ctx.fillStyle = 'rgba(10, 13, 22, 0.88)';
        ctx.fillRect(x + 8, y + 8, num >= 10 ? 64 : 48, 44);
        ctx.strokeStyle = '#3ed6ff';
        ctx.lineWidth = 3;
        ctx.strokeRect(x + 8, y + 8, num >= 10 ? 64 : 48, 44);
        ctx.fillStyle = '#ffe24b';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + 8 + (num >= 10 ? 32 : 24), y + 31);

        usedIds.push(e.id);
        promptLines.push(`${num}. [${genderTagOf(e)}] ${(e.title || '').slice(0, 40)}`);
      }

      saveStoredBatchIds(usedIds);

      currentPromptText =
        `Lihat gambar kolase bernomor 1 sampai ${batch.length} ini.\n` +
        `Untuk SETIAP nomor (1 sampai ${batch.length}), tulis SATU kalimat caption pendek (10-18 kata) memakai bahasa forum Indonesia yang sangat santai, nakal, dan sensual (gaya X/Twitter/Kaskus: asli, gila sih, anjir, parah, salting, gerah, ~).\n` +
        `Aturan wajib:\n` +
        `- Gunakan kata ganti orang ke-3 untuk orang di gambar (dia / -nya / cewek ini / cowok ini / mereka) sesuai gender di bawah — JANGAN bicara sebagai "aku".\n` +
        `- Sebutkan detail pose, ekspresi, kulit, atau pakaian yang nyata terlihat pada kotak nomor tersebut.\n` +
        `- Format jawaban HARUS bernomor 1. sampai ${batch.length}. (satu baris per nomor, tanpa kata pembuka/penutup).\n\n` +
        `Daftar subjek:\n` + promptLines.join('\n');

      currentBlob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', 0.90));
      const preview = document.getElementById('vpColPreview');
      if (preview.src && preview.src.startsWith('blob:')) URL.revokeObjectURL(preview.src);
      preview.src = URL.createObjectURL(currentBlob);
      preview.style.display = 'block';
      document.getElementById('vpColPlaceholder').style.display = 'none';
      document.getElementById('vpColDlBtn').disabled = false;
      document.getElementById('vpColCopyPromptBtn').disabled = false;
      st.textContent = `Siap: ${batch.length} kartu (#1 s/d #${batch.length}). Download kolase & copy prompt, lalu kirim ke venice.ai!`;
    } catch (err) {
      alert('Gagal membuat kolase:\n' + err.message);
    } finally {
      btn.disabled = false; btn.textContent = '🎨 Buat Kolase';
    }
  };

  window.downloadVeniceCollage = function () {
    if (!currentBlob) return;
    const url = URL.createObjectURL(currentBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `venice-batch-${Date.now().toString().slice(-5)}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('Kolase didownload!');
  };

  window.shareVeniceCollage = async function () {
    if (!currentBlob || !navigator.share) return;
    try {
      const f = new File([currentBlob], 'venice-batch.jpg', { type: 'image/jpeg' });
      await navigator.share({ files: [f], text: currentPromptText });
    } catch (_) {}
  };

  window.copyVeniceCollagePrompt = function () {
    if (!currentPromptText) return;
    copyText(currentPromptText, 'Prompt untuk Venice disalin!');
  };

  function parseNumberedReplies(text) {
    const map = new Map();
    const lines = String(text || '').split(/\r?\n/);
    let curNum = null;
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      const m = line.match(/^(?:\*{0,2}|#)?(?:\[(\d{1,2})\]\s*|(\d{1,2})\*{0,2}[\.\)\]:\-–]+\*{0,2}\s*)(.+)$/);
      if (m) {
        curNum = parseInt(m[1] || m[2], 10);
        const val = m[3].replace(/^\*{1,2}|\*{1,2}$/g, '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
        if (curNum >= 1 && val) map.set(curNum, val);
      } else if (curNum !== null && map.has(curNum)) {
        const cleanExtra = line.replace(/^\*{1,2}|\*{1,2}$/g, '').replace(/^["'“”]+|["'“”]+$/g, '').trim();
        if (cleanExtra) map.set(curNum, (map.get(curNum) + ' ' + cleanExtra).trim());
      }
    }
    return map;
  }

  window.applyVeniceCollageCaptions = async function () {
    const ids = loadStoredBatchIds();
    if (!ids.length) { alert('Belum ada daftar batch. Tekan "🎨 Buat Kolase" dulu.'); return; }
    const raw = document.getElementById('vpColReply').value.trim();
    if (!raw) { alert('Paste dulu jawaban bernomor (1. ... 2. ...) dari Venice.'); return; }

    const parsed = parseNumberedReplies(raw);
    if (!parsed.size) { alert('Tidak ditemukan baris bernomor seperti "1. ..."'); return; }

    let updated = 0;
    for (const [num, cap] of parsed.entries()) {
      const id = ids[num - 1];
      if (!id) continue;
      const e = entries.find(x => x.id === id);
      if (!e) continue;
      e.caption = cap.slice(0, 180);
      e.captionAI = true;
      e.captionSource = 'venice';
      e.updatedAt = Date.now();
      await idb.put('entries', e);
      updated++;
    }

    if (updated) {
      await writeVaultJson();
      renderAll();
      if (typeof modalId !== 'undefined' && modalId && typeof renderModal === 'function') await renderModal();
      document.getElementById('vpColReply').value = '';
      toast(`🦊 ${updated} kartu berhasil diisi caption Venice!`);
    } else {
      toast('Tidak ada nomor yang cocok dengan batch saat ini.');
    }
  };

  const tb = document.querySelector('.toolbar');
  if (tb && !document.getElementById('vpColOpenBtn')) {
    const b = document.createElement('button');
    b.className = 'btn ai';
    b.id = 'vpColOpenBtn';
    b.textContent = '🖼 Kolase Venice (Manual)';
    b.title = 'Gabung 10 kartu jadi 1 gambar bernomor untuk dikirim manual ke web venice.ai';
    b.onclick = () => window.openCollageCaptionTool();
    tb.appendChild(b);
  }
})();
