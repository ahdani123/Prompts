(function () {
  /* 1. SEMBUNYIKAN CATEGORIES & PASANG TOMBOL UI */
  if (!document.getElementById('addonHideCatsStyle')) {
    const st = document.createElement('style');
    st.id = 'addonHideCatsStyle';
    st.textContent = `
      #categoryInput, #aiCatBtn, #catBar .cat-row:nth-child(2), .modal-cat-row,
      .badges-tl .cat-badge:not(.girl):not(.boy):not(.couple):not(.androgynous):not(.girls):not(.boys) { display: none !important; }
      .composer .row-3 { grid-template-columns: 1.4fr 1fr !important; }
      @media(max-width:720px){ .composer .row-3 { grid-template-columns: 1fr !important; } }
      .ai-review-box{background:#0b1220;border:1px solid #2b3d63;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;font-size:.78rem}
      .ai-scores{display:flex;gap:8px;flex-wrap:wrap}
      .ai-score-pill{padding:4px 10px;border-radius:999px;font-weight:700;font-size:.74rem;border:1px solid rgba(62,214,255,.35);background:rgba(62,214,255,.1);color:#bdf3ff}
      .ai-score-pill.good{border-color:rgba(61,220,151,.45);background:rgba(61,220,151,.12);color:#9bf5cd}
      .ai-score-pill.mid{border-color:rgba(255,194,75,.45);background:rgba(255,194,75,.12);color:#ffe4a6}
      .ai-score-pill.low{border-color:rgba(255,118,118,.45);background:rgba(255,118,118,.12);color:#ffb3b3}
    `;
    document.head.appendChild(st);
  }

  const actionsBar = document.querySelector('.topbar .actions');
  if (actionsBar && !document.getElementById('syncDriveBtn')) {
    const refBtn = document.getElementById('scanBtn');
    const syncBtn = document.createElement('button');
    syncBtn.className = 'btn primary'; syncBtn.id = 'syncDriveBtn'; syncBtn.textContent = '🔄 Sync Drive';
    syncBtn.onclick = () => window.syncWithDrive && window.syncWithDrive();

    const kBtn = document.createElement('button');
    kBtn.className = 'btn'; kBtn.id = 'koofrBtn'; kBtn.textContent = '☁ Koofr Cloud';
    kBtn.onclick = () => window.openKoofrModal && window.openKoofrModal();

    if (refBtn) { actionsBar.insertBefore(kBtn, refBtn); actionsBar.insertBefore(syncBtn, refBtn); }
    else { actionsBar.appendChild(kBtn); actionsBar.appendChild(syncBtn); }
  }

  const toolbar = document.querySelector('.toolbar');
  if (toolbar && !document.getElementById('cleanTagsBtn')) {
    const cb = document.createElement('button');
    cb.className = 'btn ai'; cb.id = 'cleanTagsBtn'; cb.textContent = '🏷 Tag Sesuai Gambar (AI)';
    cb.onclick = () => window.aiCleanAllTags && window.aiCleanAllTags();
    toolbar.appendChild(cb);
  }

  if (!document.getElementById('koofrModal')) {
    const m = document.createElement('div');
    m.className = 'modal-backdrop'; m.id = 'koofrModal';
    m.onclick = ev => { if (ev.target === m) m.classList.remove('open'); };
    m.innerHTML = `<div class="modal single"><div class="modal-info">
      <button class="close-x" onclick="document.getElementById('koofrModal').classList.remove('open')">×</button>
      <h2>☁ Koofr WebDAV (Versi Web)</h2>
      <div style="font-size:.76rem;color:var(--dim)">Terhubung via Cloudflare Worker pribadi kamu. Enkripsi <b>AES-256 (TVAULT1)</b> kompatibel 100% dengan APK.</div>
      <div class="field"><label>URL Cloudflare Worker Proxy</label><input class="input" id="kwWorker" placeholder="https://hidden-bird-f45b.xxx.workers.dev" /></div>
      <div class="field"><label>URL Folder WebDAV Koofr</label><input class="input" id="kwUrl" placeholder="https://app.koofr.net/dav/Koofr/PromptVault" /></div>
      <div class="field"><label>Email / Username Koofr</label><input class="input" id="kwUser" placeholder="email@gmail.com" /></div>
      <div class="field"><label>App Password WebDAV Koofr</label><input class="input" id="kwPass" type="password" autocomplete="off" /></div>
      <div class="field"><label>Password Enkripsi AES-256 (samakan dengan APK)</label><input class="input" id="kwEnc" type="password" autocomplete="off" /></div>
      <div class="modal-actions">
        <button class="btn primary" id="kwConnectBtn" onclick="connectKoofrWeb()">☁ Simpan &amp; Hubungkan</button>
        <button class="btn" onclick="clearKoofrWebCache()">🧹 Bersihkan Cache</button>
        <button class="btn danger" onclick="disconnectKoofrWeb()">Putus Cloud</button>
      </div>
    </div></div>`;
    document.body.appendChild(m);
  }

  /* 2. PARSER METADATA PENUH, SEED ANGKA BANYAK DI BAWAH & ANTI KALIMAT JADI TAG */
  try {
    const SENTENCE_START_RE = /^(?:a |an |the |create |depicted |with |and |his |her |he |she |it |this |there |overall |wearing |suggesting |indicating |adding |in a |on a )/i;
    window.extractTags = function (promptText) {
      if (!promptText) return [];
      const out = [], seen = new Set();
      String(promptText).replace(/<lora:[^>]+>/gi, ' ').split(/[,\n;|.]/).forEach(raw => {
        let t = raw.trim().replace(/^[([{<]+|[)\]}>]+$/g, '').replace(/:[0-9.]+/g, '').replace(/^[([{<]+|[)\]}>]+$/g, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 30 || SENTENCE_START_RE.test(t) || t.split(/\s+/).length > 4) return;
        t = t.toLowerCase();
        if (/^[\d\s.\-+]+$/.test(t) || seen.has(t)) return;
        seen.add(t); out.push(t);
      });
      return out;
    };
    extractTags = window.extractTags;

    function extractComfySeed(rawPromptStr) {
      if (!rawPromptStr || typeof rawPromptStr !== 'string') return '';
      const cleaned = rawPromptStr.replace(/\0+$/g, '').trim();
      const candidates = [];
      try {
        const obj = JSON.parse(cleaned.replace(/\bNaN\b/g, 'null'));
        const list = Object.entries(obj).sort((a, b) => (Number(a[0]) || 0) - (Number(b[0]) || 0));
        for (const [, node] of list) {
          const inp = (node && node.inputs) || {};
          for (const key of ['seed', 'noise_seed', 'rand_seed', 'seed_num']) {
            const v = inp[key];
            if (v === undefined || v === null || typeof v === 'object') continue;
            const s = String(v).trim();
            if (/^\d+$/.test(s) && s !== '-1') candidates.push(s);
          }
        }
      } catch (_) {}
      // Regex fallback jika JSON ada karakter aneh
      if (!candidates.length) {
        const re = /"(?:seed|noise_seed|rand_seed|seed_num)"\s*:\s*"?(\d{5,})"?/g;
        let m; while ((m = re.exec(cleaned)) !== null) candidates.push(m[1]);
      }
      if (!candidates.length) return '';
      let best = candidates[0];
      for (let i = 1; i < candidates.length; i++) if (candidates[i].length >= best.length) best = candidates[i];
      return best;
    }

    function extractSeedFromFilename(name = '') {
      const m = String(name).match(/-(\d{6,16})-\d+\.[a-z0-9]+$/i);
      return m ? m[1] : '';
    }

    window.formatParamsBlock = function (obj) {
      const g = obj || emptyGenObj();
      const denoiseVal = (g.denoise !== undefined && g.denoise !== null && String(g.denoise).trim() !== '' && g.denoise !== '-') ? g.denoise : '0';
      const lines = [
        `Size: ${g.size || '-'}`, `Seed: ${g.seed || '-'}`,
        `Model: ${g.model && g.model !== '[object Object]' ? g.model : '-'}`,
        `Steps: ${g.steps || '-'}`, `CFG scale: ${g.cfg || '-'}`,
        `Sampler: ${g.sampler || '-'}`, `KSampler: ${g.ksampler || '-'}`,
        `Schedule: ${g.schedule || '-'}`, `Guidance: ${g.guidance || '-'}`,
        `VAE: ${g.vae || '-'}`, `Denoising strength: ${denoiseVal}`, `Clip skip: ${g.clipSkip || '-'}`
      ];
      if (Array.isArray(g.extra)) {
        for (const ex of g.extra) {
          if (!ex) continue;
          let s = String(ex).replace(/,\s*$/, '');
          if (/^ADetailer prompt:\s*$/i.test(s)) s = 'ADetailer prompt: ';
          if (s.trim()) lines.push(s);
        }
      }
      return lines.map((line, i) => (i < lines.length - 1 ? line + ',' : line)).join('\n');
    };
    formatParamsBlock = window.formatParamsBlock;

    window.formatGenerationData = function (e, opts) {
      const clean = Boolean(opts && opts.clean);
      let pos = (clean ? stripBlockedFromPrompt(e.prompt || '') : (e.prompt || '')).trim();
      let neg = (e.negativePrompt || '').trim();
      if (pos && !pos.endsWith(',')) pos += ',';
      if (neg && !neg.endsWith(',')) neg += ',';
      const pObj = e.params ? parseParamsToObject(e.params) : (e.gen || emptyGenObj());
      return `Prompt: ${pos}\nNegative prompt: ${neg}\n${formatParamsBlock(pObj)}`;
    };
    formatGenerationData = window.formatGenerationData;

    const origParseJson = window.parseJsonMetadata;
    window.parseJsonMetadata = function (obj, comfySeed = '') {
      if (!obj || typeof obj !== 'object') return null;
      if (typeof obj.prompt === 'string' || typeof obj.positive === 'string' || typeof obj.positivePrompt === 'string') {
        const pos = String(obj.prompt || obj.positive || obj.positivePrompt || '').trim();
        if (isUsefulPrompt(pos)) {
          const gen = emptyGenObj(), neg = String(obj.uc || obj.negative_prompt || obj.negativePrompt || obj.negative || '').trim();
          if (obj.size) gen.size = String(obj.size); else if (obj.width && obj.height) gen.size = `${obj.width}x${obj.height}`;
          const rawSeed = (obj.seed !== undefined && obj.seed !== null) ? String(obj.seed).trim() : '';
          const preferComfy = comfySeed && (!rawSeed || rawSeed === '-1' || rawSeed === '0' || (comfySeed.length >= 5 && rawSeed.length < 5));
          gen.seed = preferComfy ? comfySeed : (rawSeed || comfySeed);

          if (obj.baseModel && typeof obj.baseModel === 'object') gen.model = String(obj.baseModel.modelFileName || obj.baseModel.label || obj.baseModel.baseModel || '');
          else if (obj.model && typeof obj.model === 'object') gen.model = String(obj.model.modelFileName || obj.model.model_name || obj.model.name || '');
          else gen.model = String(obj.model || obj.baseModel || obj.ckptName || obj.ckpt_name || '');

          if (obj.steps !== undefined) gen.steps = String(obj.steps);
          const cfgVal = obj.cfgScale ?? obj.cfg_scale ?? obj.cfg ?? obj.scale;
          if (cfgVal !== undefined) gen.cfg = String(cfgVal);
          if (obj.sampler || obj.samplerName || obj.sampler_name) gen.sampler = String(obj.sampler || obj.samplerName || obj.sampler_name);
          if (obj.ksamplerName || obj.ksampler) gen.ksampler = String(obj.ksamplerName || obj.ksampler);
          if (obj.schedule || obj.scheduler) gen.schedule = String(obj.schedule || obj.scheduler);
          if (obj.guidance !== undefined) gen.guidance = String(obj.guidance);
          if (obj.sdVae || obj.vae) gen.vae = String(obj.sdVae || obj.vae);
          const denVal = obj.denoisingStrength ?? obj.denoising_strength ?? obj.denoise ?? (obj.hires && obj.hires.denoisingStrength);
          gen.denoise = (denVal !== undefined && denVal !== null) ? String(denVal) : '0';
          if (obj.clipSkip !== undefined || obj.clip_skip !== undefined) gen.clipSkip = String(obj.clipSkip ?? obj.clip_skip);

          if (obj.adetailer && obj.adetailer.enableAdetailer && Array.isArray(obj.adetailer.args) && obj.adetailer.args.length) {
            const ad = obj.adetailer.args[0];
            if (ad.adModel) gen.extra.push(`ADetailer model: ${ad.adModel}`);
            gen.extra.push(`ADetailer prompt: ${ad.adPrompt || ''}`);
            if (ad.adNegativePrompt !== undefined) gen.extra.push(`ADetailer negative prompt: ${ad.adNegativePrompt}`);
            if (ad.adConfidence !== undefined) gen.extra.push(`ADetailer confidence: ${ad.adConfidence}`);
            if (ad.adDilateErode !== undefined) gen.extra.push(`ADetailer dilate/erode: ${ad.adDilateErode}`);
            if (ad.adMaskBlur !== undefined) gen.extra.push(`ADetailer mask blur: ${ad.adMaskBlur}`);
            if (ad.adDenoisingStrength !== undefined) gen.extra.push(`ADetailer denoising strength: ${ad.adDenoisingStrength}`);
            if (ad.adInpaintOnlyMasked !== undefined) gen.extra.push(`ADetailer inpaint only masked: ${ad.adInpaintOnlyMasked}`);
            if (ad.adInpaintOnlyMaskedPadding !== undefined) gen.extra.push(`ADetailer inpaint padding: ${ad.adInpaintOnlyMaskedPadding}`);
          }
          return { positive: pos, negative: neg, params: formatParamsBlock(gen), gen };
        }
      }
      return origParseJson ? origParseJson(obj) : null;
    };
    parseJsonMetadata = window.parseJsonMetadata;

    const origInterpretChunks = window.interpretChunksMap;
    window.interpretChunksMap = function (chunks, fileName = '') {
      const lowerMap = {};
      for (const [k, v] of Object.entries(chunks || {})) lowerMap[k.toLowerCase()] = typeof v === 'string' ? v.replace(/\0+$/g, '') : v;
      let comfySeed = '';
      if (lowerMap.prompt && typeof lowerMap.prompt === 'string') comfySeed = extractComfySeed(lowerMap.prompt);
      if (!comfySeed) comfySeed = extractSeedFromFilename(fileName);
      if (lowerMap.generation_data && typeof lowerMap.generation_data === 'string' && lowerMap.generation_data.trim().startsWith('{')) {
        try {
          const res = parseJsonMetadata(JSON.parse(lowerMap.generation_data.trim()), comfySeed);
          if (res && isUsefulPrompt(res.positive)) return res;
        } catch (_) {}
      }
      return origInterpretChunks ? origInterpretChunks(lowerMap) : null;
    };
    interpretChunksMap = window.interpretChunksMap;

    const origReadImageMetadata = window.readImageMetadata;
    window.readImageMetadata = async function (file) {
      if (!file) return null;
      const dec = new TextDecoder('utf-8', { fatal: false });
      try {
        const buf = await file.arrayBuffer(), v = new DataView(buf);
        if (v.byteLength >= 16 && v.getUint32(0) === 0x89504E47) {
          let off = 8; const chunks = {};
          while (off + 8 <= v.byteLength) {
            const len = v.getUint32(off), ctype = String.fromCharCode(v.getUint8(off+4),v.getUint8(off+5),v.getUint8(off+6),v.getUint8(off+7));
            off += 8; if (ctype === 'IEND') break; if (off + len > v.byteLength || ctype === 'IDAT') { off += len + 4; continue; }
            const bytes = new Uint8Array(buf, off, len);
            if (ctype === 'tEXt') { const nul = bytes.indexOf(0); if (nul > 0) chunks[dec.decode(bytes.subarray(0, nul))] = dec.decode(bytes.subarray(nul + 1)); }
            else if (ctype === 'zTXt') { const nul = bytes.indexOf(0); if (nul > 0 && nul + 2 < bytes.length) { const raw = await inflateZlib(bytes.subarray(nul + 2)); if (raw) chunks[dec.decode(bytes.subarray(0, nul))] = dec.decode(raw); } }
            else if (ctype === 'iTXt') {
              const nul = bytes.indexOf(0);
              if (nul > 0 && nul + 3 <= bytes.length) {
                const key = dec.decode(bytes.subarray(0, nul)), compFlag = bytes[nul + 1]; let p = nul + 3;
                const z1 = bytes.indexOf(0, p); if (z1 !== -1) p = z1 + 1; const z2 = bytes.indexOf(0, p); if (z2 !== -1) p = z2 + 1;
                let valBytes = bytes.subarray(p); if (compFlag === 1) { const raw = await inflateZlib(valBytes); if (raw) valBytes = raw; }
                chunks[key] = dec.decode(valBytes);
              }
            }
            off += len + 4;
          }
          return interpretChunksMap(chunks, file.name || '');
        }
      } catch (_) {}
      return origReadImageMetadata ? origReadImageMetadata(file) : null;
    };
    readImageMetadata = window.readImageMetadata;
  } catch (err) { console.warn('Parser err:', err); }

  /* 3. AI REVIEW & TAG SESUAI GAMBAR */
  try {
    window.aiTagImage = async function (entryId, imgIdx = null, { quiet = false } = {}) {
      if (!AI.ready()) return openAISettings();
      if (!dirHandle && savedHandle) await reconnectFolder({ silent: true });
      const e = entries.find(x => x.id === entryId), idx = imgIdx !== null ? imgIdx : (modalId === entryId ? modalIdx : 0), targetPath = e && e.images && e.images[idx];
      if (!e || !targetPath) return false;
      const src = await resolveSrc(targetPath); if (!src) return false;
      if (!quiet) toast('Meninjau gambar & menyaring tag yang cocok…');
      try {
        const visionPart = await toVisionPart(src);
        const rules = 'Look ONLY at the actual image:\n1) "filename": 3-6 lowercase hyphenated words (CHARACTER -> APPEARANCE -> SETTING).\n2) "title": "Character — Detail 1, Detail 2".\n3) "femaleCount","maleCount","ambiguousCount","mainAmbiguous": visible main characters.\n4) "focusX","focusY": 0-100 face coords.\n5) "tags": 12-20 SHORT (1-3 words MAX, lowercase) visual tags ACTUALLY VISIBLE in the image. NEVER copy long prompt sentences.';
        const props = { filename:{type:'STRING'}, title:{type:'STRING'}, femaleCount:{type:'INTEGER'}, maleCount:{type:'INTEGER'}, ambiguousCount:{type:'INTEGER'}, mainAmbiguous:{type:'BOOLEAN'}, focusX:{type:'INTEGER'}, focusY:{type:'INTEGER'}, tags:{type:'ARRAY',items:{type:'STRING'}} };
        const out = await callGemini(rules, [{ text: isUsefulPrompt(e.prompt) ? `Prompt ref: ${e.prompt.slice(0, 300)}` : 'Tag image.' }, visionPart], { json:true, schema:{ type:'OBJECT', properties:props, required:Object.keys(props) } });
        const parsed = JSON.parse(out.replace(/^```json\s*|```$/g, '').trim());
        const cleanTags = [...new Set((parsed.tags || []).map(t => String(t).toLowerCase().replace(/[_]+/g, ' ').trim()).filter(t => t && t.length <= 28 && t.split(/\s+/).length <= 3))];
        if (cleanTags.length) e.tags = cleanTags; e.tagsVerified = true;
        const filename = sanitizeSlug(parsed.filename), targetGender = cleanGender(e.gender) || categorizeCounts(+parsed.femaleCount||0,+parsed.maleCount||0,+parsed.ambiguousCount||0,parsed.mainAmbiguous===true) || guessGenderFromPrompt(e.prompt);
        if (!cleanGender(e.gender)) e.gender = targetGender;
        const fx = Math.max(0, Math.min(100, Math.round(+parsed.focusX || 50))), fy = Math.max(0, Math.min(100, Math.round(+parsed.focusY || 30)));
        if (idx === 0) { e.focus = { x:fx, y:fy }; if (!e.customTitle && parsed.title) { e.title = parsed.title.trim(); e.aiNamed = true; } }
        let finalPath = targetPath; if (dirHandle) { finalPath = await moveOrRenameImageOnDisk(targetPath, filename, targetGender); e.images[idx] = finalPath; }
        e.focusMap = { ...(e.focusMap || {}), [finalPath]: { x:fx, y:fy } }; e.updatedAt = Date.now();
        await idb.put('entries', e); await writeVaultJson(); renderAll(); if (modalId === entryId) await renderModal();
        if (!quiet) toast(`${cleanTags.length} tag sesuai gambar disimpan!`);
        return true;
      } catch (err) { if (quiet) throw err; alert('Tag gagal:\n' + err.message); return false; }
    };
    aiTagImage = window.aiTagImage;

    window.aiReviewEntry = async function (entryId) {
      if (!AI.ready()) return openAISettings();
      if (!dirHandle && savedHandle) await reconnectFolder({ silent: true });
      const e = entries.find(x => x.id === entryId); if (!e) return;
      const targetPath = e.images && e.images[modalId === entryId ? modalIdx : 0], src = targetPath ? await resolveSrc(targetPath) : '';
      const btn = document.querySelector(`[data-aireview="${entryId}"]`); if (btn) { btn.disabled = true; btn.textContent = '🔎 Mereview…'; }
      toast('Gemini mereview kecocokan gambar & efektivitas prompt…');
      try {
        const parts = [{ text: `Prompt:\n${e.prompt || '-'}\n\nNegative:\n${e.negativePrompt || '-'}\n\nParams:\n${e.params || '-'}` }];
        if (src) parts.push(await toVisionPart(src));
        const sys = 'Review IMAGE + PROMPT:\n1) "matchScore" (0-100): image match to prompt.\n2) "effectivenessScore" (0-100): prompt clarity & efficiency.\n3) "matched": 3-5 short items (Indonesian) that succeeded.\n4) "missed": 0-4 short items (Indonesian) that failed/missing.\n5) "summary": 2-3 sentences in Indonesian.\n6) "improvedPrompt": concise, stronger English prompt.' + (blockedWords.length ? ` NEVER use: ${blockedWords.join(', ')}.` : '') + '\n7) "visualTags": 12-20 SHORT (1-3 words MAX, lowercase) tags ACTUALLY VISIBLE in image.';
        const schema = { type:'OBJECT', properties:{ matchScore:{type:'INTEGER'}, effectivenessScore:{type:'INTEGER'}, matched:{type:'ARRAY',items:{type:'STRING'}}, missed:{type:'ARRAY',items:{type:'STRING'}}, summary:{type:'STRING'}, improvedPrompt:{type:'STRING'}, visualTags:{type:'ARRAY',items:{type:'STRING'}} }, required:['matchScore','effectivenessScore','matched','missed','summary','improvedPrompt','visualTags'] };
        const parsed = JSON.parse((await callGemini(sys, parts, { json:true, schema })).replace(/^```json\s*|```$/g, '').trim());
        e.aiReview = { matchScore:Math.max(0,Math.min(100,Math.round(+parsed.matchScore||0))), effectivenessScore:Math.max(0,Math.min(100,Math.round(+parsed.effectivenessScore||0))), matched:parsed.matched||[], missed:parsed.missed||[], summary:String(parsed.summary||'').trim(), improvedPrompt:stripBlockedFromPrompt(String(parsed.improvedPrompt||'').trim()), reviewedAt:Date.now() };
        const cleanTags = [...new Set((parsed.visualTags || []).map(t => String(t).toLowerCase().replace(/[_]+/g, ' ').trim()).filter(t => t && t.length <= 28 && t.split(/\s+/).length <= 3))];
        if (cleanTags.length) { e.tags = cleanTags; e.tagsVerified = true; }
        e.updatedAt = Date.now(); await idb.put('entries', e); await writeVaultJson(); renderAll(); if (modalId === entryId) await renderModal();
        toast(`Cocok ${e.aiReview.matchScore}% · Efektif ${e.aiReview.effectivenessScore}%`);
      } catch (err) { alert('AI Review gagal:\n' + err.message); }
      finally { if (btn) { btn.disabled = false; btn.textContent = '🔎 AI Review'; } }
    };

    window.applyImprovedPrompt = async function (entryId) {
      const e = entries.find(x => x.id === entryId); if (!e || !e.aiReview?.improvedPrompt) return;
      if (!confirm('Ganti prompt dengan versi saran AI?')) return;
      e.prompt = e.aiReview.improvedPrompt; e.updatedAt = Date.now();
      await idb.put('entries', e); await writeVaultJson(); renderAll(); if (modalId === entryId) await renderModal(); toast('Prompt diperbarui!');
    };

    let cleanTagsRunning = false;
    window.aiCleanAllTags = async function () {
      if (cleanTagsRunning) { batchCancel = true; return; }
      if (batchRunning || renameRunning || reassignRunning) return;
      if (!AI.ready()) return openAISettings();
      let targets = entries.filter(e => e.images?.length && (!e.tagsVerified || !e.tags?.length || e.tags.some(t => t.length > 26 || t.split(/\s+/).length > 3)));
      if (!targets.length) { if (!confirm('Semua card tag-nya sudah bersih. Tinjau ulang semua?')) return; targets = entries.filter(e => e.images?.length); }
      else if (!confirm(`Rapikan tag ${targets.length} card sesuai gambar?`)) return;
      cleanTagsRunning = true; batchCancel = false; const btn = $('cleanTagsBtn'); let done = 0;
      try {
        for (let i = 0; i < targets.length; i++) {
          if (batchCancel) break; if (btn) btn.textContent = `⏹ Stop (${i + 1}/${targets.length})`;
          try { if (await window.aiTagImage(targets[i].id, 0, { quiet:true })) done++; } catch (_) {}
          if (i < targets.length - 1 && !batchCancel) await new Promise(r => setTimeout(r, 650));
        }
        toast(`Selesai: ${done} card dirapikan`);
      } finally { cleanTagsRunning = false; batchCancel = false; if (btn) btn.textContent = '🏷 Tag Sesuai Gambar (AI)'; }
    };

    const origRenderModal = window.renderModal;
    window.renderModal = async function () {
      await origRenderModal();
      const e = entries.find(x => x.id === modalId), info = document.getElementById('modalInfo');
      if (!e || !info) return;
      const act = info.querySelector('.modal-actions');
      if (act && !act.querySelector('[data-aireview]')) {
        const rb = document.createElement('button'); rb.className = 'btn ai'; rb.setAttribute('data-aireview', e.id);
        rb.textContent = e.aiReview ? '🔎 Re-review AI' : '🔎 AI Review';
        rb.onclick = () => window.aiReviewEntry(e.id);
        act.insertBefore(rb, act.firstChild);
      }
      if (e.aiReview && !info.querySelector('.ai-review-box')) {
        const r = e.aiReview, cls = s => s >= 80 ? 'good' : (s >= 55 ? 'mid' : 'low'), box = document.createElement('div');
        box.className = 'ai-review-box';
        box.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong style="color:#fff">🔎 AI Review</strong>
            <div class="ai-scores"><span class="ai-score-pill ${cls(r.matchScore)}">🎯 Cocok: ${r.matchScore}%</span><span class="ai-score-pill ${cls(r.effectivenessScore)}">⚡ Efektif: ${r.effectivenessScore}%</span></div>
          </div>
          <div style="color:#d6dffa">${esc(r.summary)}</div>
          ${r.matched?.length ? `<div style="color:#9bf5cd"><b>✅ Muncul:</b> ${esc(r.matched.join(', '))}</div>` : ''}
          ${r.missed?.length ? `<div style="color:#ffb3b3"><b>❌ Kurang:</b> ${esc(r.missed.join(', '))}</div>` : ''}
          ${r.improvedPrompt ? `<div style="margin-top:4px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><b style="color:#3ed6ff">✨ Saran Prompt</b><div style="display:flex;gap:5px"><button class="btn sm" id="cpSugBtn">Copy</button><button class="btn sm primary" id="apSugBtn">Pakai</button></div></div><div class="code-block" style="max-height:110px">${esc(r.improvedPrompt)}</div></div>` : ''}`;
        info.insertBefore(box, act || null);
        box.querySelector('#cpSugBtn')?.addEventListener('click', () => copyText(r.improvedPrompt, 'Saran disalin!'));
        box.querySelector('#apSugBtn')?.addEventListener('click', () => window.applyImprovedPrompt(e.id));
      }
    };
    renderModal = window.renderModal;
  } catch (err) { console.warn('Review err:', err); }

  /* 4. KOOFR WEBDAV PROXY + AES-256 (TVAULT1) + 🔄 SYNC DRIVE */
  const KOOFR = {
    cfg: (() => { try { return JSON.parse(localStorage.getItem('koofr_web_cfg') || '{}'); } catch (_) { return {}; } })(),
    save(obj) { this.cfg = { ...this.cfg, ...obj }; localStorage.setItem('koofr_web_cfg', JSON.stringify(this.cfg)); },
    ready() { return Boolean(this.cfg.worker && this.cfg.url && this.cfg.user && this.cfg.pass); }
  };
  window.KOOFR = KOOFR;
  const koofrKnownDirs = new Set();

  async function tVaultDeriveKey(password, saltBytes) {
    const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name:'PBKDF2', salt:saltBytes, iterations:65536, hash:'SHA-256' }, baseKey, { name:'AES-GCM', length:256 }, false, ['encrypt','decrypt']);
  }
  async function tVaultEncrypt(plainUint8, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const cipherBuf = await crypto.subtle.encrypt({ name:'AES-GCM', iv, tagLength:128 }, await tVaultDeriveKey(password, salt), plainUint8);
    const out = new Uint8Array(35 + cipherBuf.byteLength);
    out.set(new TextEncoder().encode('TVAULT1'), 0); out.set(salt, 7); out.set(iv, 23); out.set(new Uint8Array(cipherBuf), 35);
    return out;
  }
  async function tVaultDecrypt(blobUint8, password) {
    if (blobUint8.byteLength <= 35 || new TextDecoder().decode(blobUint8.subarray(0, 7)) !== 'TVAULT1') return blobUint8;
    if (!password) throw new Error('Password Enkripsi AES-256 kosong');
    return new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:blobUint8.subarray(23, 35), tagLength:128 }, await tVaultDeriveKey(password, blobUint8.subarray(7, 23)), blobUint8.subarray(35)));
  }
  function davBuildUrl(baseUrl, relPath, isDir = false) {
    const b = String(baseUrl).trim().replace(/\/+$/, ''), r = String(relPath || '').replace(/^\/+|\/+$/g, '');
    if (!r) return isDir ? `${b}/` : b;
    const enc = r.split('/').filter(Boolean).map(s => encodeURIComponent(s)).join('/');
    return isDir ? `${b}/${enc}/` : `${b}/${enc}`;
  }
  async function davFetch(targetUrl, { method = 'GET', headers = {}, body = undefined } = {}) {
    const worker = String(KOOFR.cfg.worker || '').trim().replace(/\/+$/, ''), auth = 'Basic ' + btoa(unescape(encodeURIComponent(`${KOOFR.cfg.user}:${KOOFR.cfg.pass}`)));
    return fetch(`${worker}?url=${encodeURIComponent(targetUrl)}`, { method: (method==='PROPFIND'||method==='MKCOL')?'POST':method, headers:{'Authorization':auth,'X-Target-Url':targetUrl,'X-Dav-Method':method,...headers}, body });
  }
  async function davEnsureDir(relDir) {
    const clean = String(relDir || '').replace(/^\/+|\/+$/g, ''); if (clean && koofrKnownDirs.has(clean)) return true;
    if (!koofrKnownDirs.has('')) { const r0 = await davFetch(davBuildUrl(KOOFR.cfg.url, '', true), { method:'MKCOL' }); if ([200,201,204,301,302,405].includes(r0.status)) koofrKnownDirs.add(''); else if (r0.status===401||r0.status===403) throw new Error(`HTTP ${r0.status} — Email/App Password salah`); }
    let cur = '';
    for (const seg of clean.split('/').filter(Boolean)) { cur = cur ? `${cur}/${seg}` : seg; if (!koofrKnownDirs.has(cur)) { const r = await davFetch(davBuildUrl(KOOFR.cfg.url, cur, true), { method:'MKCOL' }); if ([200,201,204,301,302,405].includes(r.status)) koofrKnownDirs.add(cur); else throw new Error(`MKCOL HTTP ${r.status}`); } }
    return true;
  }
  function parseDavXml(xmlText, requestedDirUrl) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml'), reqPath = decodeURIComponent(new URL(requestedDirUrl).pathname).replace(/\/+$/, ''), out = [];
    for (const resp of doc.getElementsByTagNameNS('*', 'response')) {
      const hrefEl = resp.getElementsByTagNameNS('*', 'href')[0]; if (!hrefEl) continue;
      let href = (hrefEl.textContent || '').trim(); if (/^https?:/i.test(href)) href = new URL(href).pathname;
      const dec = decodeURIComponent(href).replace(/\/+$/, ''); if (!dec || dec === reqPath) continue;
      const name = dec.split('/').pop(); if (!name || name === '.nomedia') continue;
      out.push({ name, isDir: resp.getElementsByTagNameNS('*', 'collection').length > 0 });
    }
    return out;
  }
  function makeWebDavDirHandle(relDir = '', dirName = 'Koofr Cloud') {
    const PXML = '<?xml version="1.0" encoding="utf-8"?><D:propfind xmlns:D="DAV:"><D:prop><D:resourcetype/></D:prop></D:propfind>';
    return {
      kind:'directory', name:dirName, _koofrWeb:true, _relDir:relDir,
      async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
      async getDirectoryHandle(name, opts) {
        const nextRel = relDir ? `${relDir}/${name}` : name;
        if (opts?.create) await davEnsureDir(nextRel);
        else if (!koofrKnownDirs.has(nextRel)) { const r = await davFetch(davBuildUrl(KOOFR.cfg.url, nextRel, true), { method:'PROPFIND', headers:{'Depth':'0','Content-Type':'application/xml'}, body:PXML }); if (r.status!==200&&r.status!==207) throw new DOMException('NotFound','NotFoundError'); koofrKnownDirs.add(nextRel); }
        return makeWebDavDirHandle(nextRel, name);
      },
      async getFileHandle(name, opts) {
        const nextRel = relDir ? `${relDir}/${name}` : name;
        if (!opts?.create) {
          let cached = false;
          if (name !== 'vault.json' && 'caches' in window) { const c = await caches.open('koofr_vfs_v1'); if (await c.match(davBuildUrl(KOOFR.cfg.url, nextRel, false))) cached = true; }
          if (!cached) { const r = await davFetch(davBuildUrl(KOOFR.cfg.url, nextRel, false), { method:'PROPFIND', headers:{'Depth':'0','Content-Type':'application/xml'}, body:PXML }); if (r.status!==200&&r.status!==207) throw new DOMException('NotFound','NotFoundError'); }
        }
        return {
          kind:'file', name, _relPath:nextRel,
          async getFile() {
            const fu = davBuildUrl(KOOFR.cfg.url, nextRel, false);
            if (name !== 'vault.json' && 'caches' in window) { const hit = await (await caches.open('koofr_vfs_v1')).match(fu); if (hit) { const b = await hit.blob(); return new File([b], name, { type: b.type||'application/octet-stream' }); } }
            const r = await davFetch(fu, { method:'GET' }); if (!r.ok) throw new DOMException('NotFound','NotFoundError');
            const plain = await tVaultDecrypt(new Uint8Array(await r.arrayBuffer()), KOOFR.cfg.enc || '');
            const mime = name.endsWith('.json')?'application/json':(name.endsWith('.png')?'image/png':(name.endsWith('.webp')?'image/webp':'image/jpeg'));
            const blob = new Blob([plain], { type: mime });
            if (name !== 'vault.json' && 'caches' in window) await (await caches.open('koofr_vfs_v1')).put(fu, new Response(blob, { headers:{'Content-Type':mime} }));
            return new File([blob], name, { type: mime });
          },
          async createWritable() {
            const chunks = [];
            return {
              async write(d) { chunks.push(d); },
              async close() {
                await davEnsureDir(nextRel.includes('/') ? nextRel.slice(0, nextRel.lastIndexOf('/')) : '');
                const plain = (chunks.length===1 && typeof chunks[0]==='string') ? new TextEncoder().encode(chunks[0]) : new Uint8Array(await new Blob(chunks).arrayBuffer());
                const payload = KOOFR.cfg.enc ? await tVaultEncrypt(plain, KOOFR.cfg.enc) : plain;
                const fu = davBuildUrl(KOOFR.cfg.url, nextRel, false);
                const r = await davFetch(fu, { method:'PUT', headers:{'Content-Type':'application/octet-stream'}, body:payload });
                if (!r.ok) throw new Error(`Upload HTTP ${r.status}`);
                if (name !== 'vault.json' && 'caches' in window) await (await caches.open('koofr_vfs_v1')).put(fu, new Response(new Blob([plain])));
              }
            };
          }
        };
      },
      async removeEntry(name) {
        const fu = davBuildUrl(KOOFR.cfg.url, relDir ? `${relDir}/${name}` : name, false);
        if ('caches' in window) await (await caches.open('koofr_vfs_v1')).delete(fu);
        await davFetch(fu, { method:'DELETE' });
      },
      async *entries() {
        const du = davBuildUrl(KOOFR.cfg.url, relDir, true), r = await davFetch(du, { method:'PROPFIND', headers:{'Depth':'1','Content-Type':'application/xml'}, body:PXML });
        if (r.status !== 200 && r.status !== 207) return;
        for (const it of parseDavXml(await r.text(), du)) {
          const nextRel = relDir ? `${relDir}/${it.name}` : it.name;
          if (it.isDir) { koofrKnownDirs.add(nextRel); yield [it.name, makeWebDavDirHandle(nextRel, it.name)]; }
          else yield [it.name, await this.getFileHandle(it.name, { create: true })];
        }
      }
    };
  }

  window.openKoofrModal = function () { $('kwWorker').value=KOOFR.cfg.worker||''; $('kwUrl').value=KOOFR.cfg.url||'https://app.koofr.net/dav/Koofr/PromptVault'; $('kwUser').value=KOOFR.cfg.user||''; $('kwPass').value=KOOFR.cfg.pass||''; $('kwEnc').value=KOOFR.cfg.enc||''; $('koofrModal').classList.add('open'); };
  window.connectKoofrWeb = async function ({ quiet = false } = {}) {
    if (!quiet) KOOFR.save({ worker:$('kwWorker').value.trim().replace(/\/+$/,''), url:$('kwUrl').value.trim().replace(/\/+$/,''), user:$('kwUser').value.trim(), pass:$('kwPass').value, enc:$('kwEnc').value, enabled:true });
    if (!KOOFR.ready()) { if (!quiet) alert('Lengkapi semua kolom.'); return; }
    const btn = $('kwConnectBtn'); if (btn) { btn.disabled = true; btn.textContent = 'Menghubungkan…'; }
    try {
      koofrKnownDirs.clear(); await davEnsureDir('');
      const h = makeWebDavDirHandle('', 'Koofr Cloud'); dirHandle = h; savedHandle = h; urlCache.clear();
      await syncAndEnsureFolder(); updateFolderUI(); renderAll(); $('koofrModal').classList.remove('open');
      if (!quiet) toast('☁ Terhubung ke Koofr Cloud!');
    } catch (err) { if (!quiet) alert('Gagal:\n' + err.message); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '☁ Simpan & Hubungkan'; } }
  };
  window.disconnectKoofrWeb = function () { KOOFR.save({ enabled:false }); dirHandle=null; savedHandle=null; urlCache.clear(); updateFolderUI(); renderAll(); $('koofrModal').classList.remove('open'); toast('Koneksi Koofr diputus'); };
  window.clearKoofrWebCache = async function () { urlCache.clear(); if ('caches' in window) await caches.delete('koofr_vfs_v1'); toast('Cache dibersihkan!'); };

  window.syncWithDrive = async function () {
    if (!dirHandle && savedHandle) await reconnectFolder({ silent:true });
    if (!dirHandle && !window._androidShimsInstalled && KOOFR.ready()) await window.connectKoofrWeb({ quiet:true });
    if (!dirHandle) { toast('Hubungkan folder atau ☁ Koofr Cloud dulu'); return; }
    const btn = $('syncDriveBtn'); if (btn) { btn.disabled = true; btn.textContent = '🔄 Syncing…'; }
    try {
      urlCache.clear(); const pullRes = await pullVaultJson(); await ensureImageHashes();
      const tracked = new Set(); for (const e of entries) for (const p of e.images || []) tracked.add(p);
      const diskFiles = new Map();
      async function walk(dir, pre) { for await (const [name, handle] of dir.entries()) { if (handle.kind==='directory') await walk(handle, `${pre}/${name}`); else if (handle.kind==='file'&&/\.(png|jpe?g|webp|gif)$/i.test(name)) diskFiles.set(`${pre}/${name}`,{relPath:`${pre}/${name}`,name,handle}); } }
      await walk(await dirHandle.getDirectoryHandle('images', { create:true }), 'images');
      let removedRefs = 0; const nextEntries = [];
      for (const e of entries) {
        if (e.images?.length) {
          const kept = e.images.filter(p => p.startsWith('data:') || diskFiles.has(p));
          if (kept.length !== e.images.length) { removedRefs += (e.images.length - kept.length); e.images = kept; if (!kept.length && !isUsefulPrompt(e.prompt)) { await idb.del('entries', e.id); continue; } e.updatedAt = Date.now(); await idb.put('entries', e); }
        }
        nextEntries.push(e);
      }
      entries = nextEntries; let imported = 0;
      for (const [relPath, item] of diskFiles.entries()) {
        if (tracked.has(relPath)) continue;
        try {
          const file = await item.handle.getFile(); let fileHash = '';
          if (hashSupported()) { try { fileHash = await sha256Blob(file); } catch (_) {} if (fileHash && findEntryByHash(fileHash)) continue; }
          const meta = await readImageMetadata(file), promptText = (meta && isUsefulPrompt(meta.positive)) ? meta.positive : item.name.replace(/\.[^.]+$/,'').replace(/[-_]+/g,' ');
          const gender = genderFromPath(relPath) || guessGenderFromPrompt(promptText, relPath);
          if (meta && isUsefulPrompt(meta.positive)) { const same = entries.find(x => samePrompt(x.prompt, promptText)); if (same) { same.images=[...(same.images||[]),relPath]; if (fileHash) same.imageHashes={...(same.imageHashes||{}),[relPath]:fileHash}; same.updatedAt=Date.now(); await idb.put('entries',same); imported++; continue; } }
          const entry = { id:uid(), title:(meta&&isUsefulPrompt(meta.positive))?autoTitle(promptText):slugToTitle(item.name), prompt:promptText, negativePrompt:meta?.negative||'', params:meta?.params||'', gen:meta?.gen, loras:extractLoras(promptText), tags:extractTags(promptText), images:[relPath], imageHashes:fileHash?{[relPath]:fileHash}:{}, gender, category:'', customTitle:false, aiNamed:false, starred:false, createdAt:file.lastModified||Date.now(), updatedAt:Date.now() };
          await idb.put('entries', entry); entries.push(entry); imported++;
        } catch (_) {}
      }
      await writeVaultJson(); renderAll(); toast(`Sync Drive: +${imported} baru, ${removedRefs} hilang dibersihkan (${pullRes.loaded} dari vault.json)`);
    } catch (err) { alert('Sync gagal:\n' + err.message); }
    finally { if (btn) { btn.disabled = false; btn.textContent = '🔄 Sync Drive'; } }
  };

  if (typeof renderAll === 'function') renderAll();
  if (!window._androidShimsInstalled && KOOFR.cfg.enabled && KOOFR.ready()) {
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (typeof db !== 'undefined' && db) { clearInterval(t); if (!dirHandle) window.connectKoofrWeb({ quiet: true }); }
      else if (tries > 60) clearInterval(t);
    }, 50);
  }
})();